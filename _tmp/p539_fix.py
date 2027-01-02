# -*- coding: utf-8 -*-
import pathlib
p=pathlib.Path('_tmp/p539_apply.py'); s=p.read_text(encoding='utf-8')
old_head = """EDGES={'w3':'k5','w4':'k7','w5':'k9','t10':'t11','t11':'t11g'}
for a,b in EDGES.items():
    v=N(a); assert v and v.get('n')==b and not v.get('choices'), (a,v.get('n'))
    nxt=N(b); assert nxt, b"""
new_head = """# 真正要改的宿主：都是单出边、无 choices 的节点
EDGES={'k5':'k5b','k7':'cx7','k9':'cx8','t11':'t11g'}
for a,b in EDGES.items():
    v=N(a); assert v and v.get('n')==b and not v.get('choices'), (a,v.get('n'))
    assert N(b), b"""
s=s.replace(old_head,new_head)
s=s.replace("'n':'k5',","'n':'k5b',").replace("'n':'k7',","'n':'cx7',").replace("'n':'k9',","'n':'cx8',")
s=s.replace("'bg':N('w3').get('bg','rift')","'bg':N('k5').get('bg','rift')").replace("'bg':N('w4').get('bg','rift')","'bg':N('k7').get('bg','rift')").replace("'bg':N('w5').get('bg','rift')","'bg':N('k9').get('bg','rift')")
s=s.replace("'bg':N('t10').get('bg','rift')","'bg':N('t11').get('bg','rift')").replace("'bg':N('t11').get('bg','rift'),'sp':'旁白','n':'t11g',","'bg':N('t11').get('bg','rift'),'sp':'旁白','n':'t11g',")
s=s.replace("""HEAD={'b39a':'w3','b39b':'w4','b39c':'w5','b39d':'t10','b39e':'t11'}""",
            """HEAD={'b39a':'k5','b39b':'k7','b39c':'k9','b39d':'t11'}""")
s=s.replace("""for sec,pred in HEAD.items():
    v=N(pred); assert v.get('n')==N(sec)['n'] or True
    v['n']=sec""",
"""for sec,pred in HEAD.items():
    v=N(pred); assert v.get('n'), pred
    v['n']=sec
# b39d/b39e 串成一节接一节：t11 → b39d → b39e → t11g
N('b39d')['n']='b39e'; N('b39e')['n']='t11g'""")
p.write_text(s,encoding='utf-8')
print('改好')
