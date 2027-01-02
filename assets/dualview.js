/* ===========================================================================
   dualview.js —— 信息分割内核（L7「必须互相喊」的公共底座）
   ---------------------------------------------------------------------------
   一句话：一局里两个人在同一份真相上，看到的不一样、能动的也不一样。
     hand（手）  看得见自己该看的那半，能动手
     eye（眼）   看得见藏在别处的那半（比如雷在哪），按不动，只能报
     watch（旁观）看得见全部，也按不动
     solo（单机）不分割，回到普通玩

   页面只需要三件事：
     1) 每次"动"之前过一道 canAct()，被拦就 deny()（这一下要被数出来）；
     2) 画隐藏信息时用 seesHidden() 决定画不画；
     3) 闸门读 read() —— 谁看得到、谁能动、被拦了几次、同步了几回。

   它不画东西、不管网络：画法是各页自己的几何，网络走 assets/netplay.js。
   故意留得薄：能被塞进任何一页，而不是只能在某一页成立。
   =========================================================================== */
(function () {
  'use strict';
  var VERSION = '20270106';

  var ROLES = { hand: 1, eye: 1, watch: 1, solo: 1 };

  function create(cfg) {
    cfg = cfg || {};
    var st = {
      id: String(cfg.id || 'dual'),
      role: 'solo',
      on: false,
      acts: 0,      // 真正动手的次数
      blocked: 0,   // 被拦下来的次数（指挥位乱按就涨）
      synced: 0,    // 跟对面同步过几回
      denied: []    // 最近一次被拦的原因，给人看
    };

    var api = {
      version: VERSION,
      id: function () { return st.id; },
      on: function () { return st.on; },
      role: function () { return st.role; },
      /* 进某个位份；不认识的一律当单机，不假装 */
      enter: function (role) {
        st.role = ROLES[role] ? role : 'solo';
        st.on = st.role !== 'solo';
        return api;
      },
      exit: function () { st.role = 'solo'; st.on = false; return api; },
      /* 眼和旁观都按不动 */
      canAct: function () { return st.role !== 'eye' && st.role !== 'watch'; },
      /* 眼和旁观都看得见藏起来的那半 */
      seesHidden: function () { return st.role === 'eye' || st.role === 'watch'; },
      /* 被拦：记一笔，返回 false，页面据此把提示写出去 */
      deny: function (why) {
        st.blocked++;
        if (why) { st.denied.push(String(why)); if (st.denied.length > 8) st.denied.shift(); }
        return false;
      },
      /* 放行：记一笔 */
      act: function () { st.acts++; return true; },
      /* 同步记账：不传就是 1 */
      sync: function (n) { st.synced += (typeof n === 'number' && n > 0 ? n : 1); return st.synced; },
      /* 给闸门和页面看的一份读数 */
      read: function () {
        return {
          id: st.id, on: st.on, role: st.role,
          canAct: api.canAct(), seesHidden: api.seesHidden(),
          acts: st.acts, blocked: st.blocked, synced: st.synced,
          lastDenied: st.denied.length ? st.denied[st.denied.length - 1] : ''
        };
      }
    };
    return api;
  }

  /* 统一自测骨架：四个纯问句，页面只负责答，不负责编排位份。
     这样每多铺一页，就不必再抄一遍「进手、进眼、退出、数拦」的流程。 */
  function selfTest(cfg) {
    cfg = cfg || {};
    var inst = cfg.inst, out = { ok: false, kind: 'dualview' };
    try {
      inst.enter('hand');
      out.handHidden = !!cfg.hand();
      inst.enter('eye');
      out.eyeSees = !!cfg.eye();
      var b0 = inst.read().blocked;
      out.eyeBlocked = !!cfg.blocked() && inst.read().blocked === b0 + 1;
      inst.exit();
      out.soloPlain = !!cfg.solo() && inst.on() === false;
      out.blocked = inst.read().blocked;
      out.ok = !!(out.handHidden && out.eyeSees && out.eyeBlocked && out.soloPlain);
    } catch (e) { out.err = String((e && e.message) || e); }
    return out;
  }

  window.DualView = { VERSION: VERSION, create: create, roles: ROLES, selfTest: selfTest };
})();
