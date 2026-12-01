#!/usr/bin/env python3
"""Semáforo da Fábrica Agêntica: calcula a cor de um PR por REGRAS (não por opinião de agente).

Vale a cor mais alta entre: o risco sugerido pelo Planejador (label risco:verde|amarelo|vermelho)
e as regras do repositório (semaforo.json na raiz). O Chef nunca rebaixa; só o dono, com a label
dono:rebaixa-verde ou dono:rebaixa-amarelo na issue.

Uso: semaforo.py <repo_dir> <base_ref> [labels separadas por vírgula]
Saída (stdout, JSON): {"cor": "verde|amarelo|vermelho", "motivos": [...]}
"""
import fnmatch, json, re, subprocess, sys
from pathlib import Path

ORDEM = {"verde": 0, "amarelo": 1, "vermelho": 2}
# Evidência e registro são escritos pelos agentes e pelo Chef, não são código: ficam fora das regras.
# (Lição da fase 0: a palavra "senha" num passo de login do EVIDENCIAS.md pintou um ajuste de JS de vermelho.)
FORA = ["--", ".", ":(exclude)verify/evidence", ":(exclude)context", ":(exclude)EVIDENCIAS.md"]


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True, check=True).stdout


def calcular(repo, base, labels):
    regras = json.loads((Path(repo) / "semaforo.json").read_text())
    arquivos = [a for a in git(repo, "diff", "--name-only", f"{base}...HEAD", *FORA).splitlines() if a]
    diff = git(repo, "diff", "-U0", f"{base}...HEAD", *FORA)
    linhas = [l[1:] for l in diff.splitlines() if l[:1] in "+-" and not l.startswith(("+++", "---"))]
    cor, motivos = "verde", []

    def subir(nova, motivo):
        nonlocal cor
        motivos.append(f"{nova}: {motivo}")
        if ORDEM[nova] > ORDEM[cor]:
            cor = nova

    for nivel in ("amarelo", "vermelho"):
        r = regras.get(nivel, {})
        for a in arquivos:
            for padrao in r.get("caminhos", []):
                if fnmatch.fnmatch(a, padrao):
                    subir(nivel, f"arquivo {a} casa com {padrao}")
        for palavra in r.get("palavras_no_diff", []):
            # Palavra inteira: "senha" não pode casar com "redesenha" (falso vermelho da fase 0).
            if any(re.search(rf"(?<![\w]){re.escape(palavra)}(?![\w])", l) for l in linhas):
                subir(nivel, f"o diff mexe em linhas com '{palavra}'")
        limite = r.get("linhas_alteradas_acima")
        if limite and len(linhas) > limite:
            subir(nivel, f"{len(linhas)} linhas alteradas (limite {limite})")

    for nivel in ORDEM:
        if f"risco:{nivel}" in labels:
            subir(nivel, "risco sugerido pelo Planejador")

    if cor != "verde" and "dono:rebaixa-verde" in labels:
        motivos.append(f"dono rebaixou de {cor} para verde"); cor = "verde"
    elif cor == "vermelho" and "dono:rebaixa-amarelo" in labels:
        motivos.append("dono rebaixou de vermelho para amarelo"); cor = "amarelo"
    return {"cor": cor, "motivos": motivos or ["nenhuma regra disparou"], "arquivos": arquivos}


if __name__ == "__main__":
    repo, base = sys.argv[1], sys.argv[2]
    labels = set(filter(None, (sys.argv[3] if len(sys.argv) > 3 else "").split(",")))
    print(json.dumps(calcular(repo, base, labels), ensure_ascii=False))
