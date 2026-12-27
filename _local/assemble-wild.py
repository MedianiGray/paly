# -*- coding: utf-8 -*-
"""把 games/_parts 里的分片拼成单文件 games/wild.html。
   kernel.js 内联进第一段 script，页面零外部依赖。"""
import io, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PARTS = os.path.join(ROOT, "games", "_parts")
OUT = os.path.join(ROOT, "games", "wild.html")

def read(p):
    with io.open(p, "r", encoding="utf-8") as f:
        return f.read()

shell = read(os.path.join(PARTS, "wild-1.html"))
kernel = read(os.path.join(ROOT, "assets", "kernel.js"))

if "</script" in kernel:
    sys.exit("kernel 里出现了 </script，会截断页面")

shell = shell.replace("/*__KERNEL__*/", kernel)

for i in range(2, 9):
    src = read(os.path.join(PARTS, "wild-%d.js" % i))
    if "</script" in src:
        sys.exit("wild-%d.js 里出现了 </script" % i)
    tag = "/*__PART%d__*/" % i
    if tag not in shell:
        sys.exit("缺少占位 %s" % tag)
    shell = shell.replace(tag, src)

with io.open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write(shell)

size = os.path.getsize(OUT)
lines = shell.count("\n") + 1
print("OUT %s  %d B  %d lines" % (OUT, size, lines))
