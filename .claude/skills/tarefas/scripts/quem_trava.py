"""Quem trava quem entre pessoas, lido da saída do resumo_issues.py (stdin)."""
import re
import sys

texto = sys.stdin.read().split("== Painel")[0]
pessoa = cur = None
dono, titulo, trava = {}, {}, {}
for linha in texto.splitlines():
    m = re.match(r"^(\S+) \(\d+\)", linha)
    if m:
        pessoa = m.group(1)
        continue
    m = re.match(r"^    #(\d+) (.*)", linha)
    if m:
        cur = m.group(1)
        dono[cur], titulo[cur] = pessoa, m.group(2)
        continue
    m = re.search(r"está: travada por (.*)", linha)
    if m and cur:
        trava[cur] = re.findall(r"#(\d+)", m.group(1))
for card, raizes in trava.items():
    for raiz in raizes:
        if raiz in dono and dono[raiz] != dono[card]:
            print(f"{dono[raiz]} #{raiz} trava {dono[card]} #{card} {titulo[card][:80]}")
