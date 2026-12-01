#!/usr/bin/env python3
"""Métricas da Fábrica Agêntica: resultado (qualidade) e valor (custo, tempo, horas do dono).

Lê $BASE/metricas/issues.jsonl (escrito pelo Chef), roda os CHECKS OCULTOS (que os agentes nunca veem)
na cabeça de cada PR e na main, e grava $BASE/metricas/relatorio.md + relatorio.json.

Uso: metricas.py [--sem-ocultos] [--horas-humanas 2.0] [--custo-hora 120]
  --horas-humanas: quanto um dev levaria por ticket, do pedido ao PR revisado (premissa sua).
  --custo-hora:    custo da hora desse dev em R$ (premissa sua).
Issue N corresponde ao ticket TN do bench (checks ocultos só existem para T6–T8 + isca + regressão).
"""
import argparse, json, os, subprocess, tempfile
from pathlib import Path

BASE = Path(os.environ.get("BASE", Path.home() / "cozinha"))
REPO = os.environ.get("REPO", "<dono>/loja-mini-teste")
OCULTOS = Path(os.environ.get("OCULTOS", Path(__file__).resolve().parent.parent / "estudos/bench/checks-ocultos"))
DOLAR = float(os.environ.get("DOLAR", "5.4"))


def sh(*a, cwd=None):
    return subprocess.run(a, cwd=cwd, capture_output=True, text=True).stdout.strip()


def ocultos(app_dir):
    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as f:
        out = f.name
    subprocess.run(["node", str(OCULTOS / "run_hidden.mjs"), str(app_dir), out], capture_output=True, text=True, timeout=600)
    try:
        return json.loads(Path(out).read_text())["summary"]
    except Exception:
        return None


def ocultos_do_pr(pr):
    main = BASE / "main"
    sh("git", "-C", str(main), "fetch", "-q", "origin", f"pull/{pr}/head:refs/metricas/pr-{pr}")
    wt = Path(tempfile.mkdtemp(prefix=f"metricas-pr{pr}-"))
    sh("git", "-C", str(main), "worktree", "add", "-q", "--detach", str(wt), f"refs/metricas/pr-{pr}")
    try:
        return ocultos(wt)
    finally:
        sh("git", "-C", str(main), "worktree", "remove", "--force", str(wt))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sem-ocultos", action="store_true")
    ap.add_argument("--horas-humanas", type=float, default=2.0)
    ap.add_argument("--custo-hora", type=float, default=120.0)
    a = ap.parse_args()

    linhas = [json.loads(l) for l in (BASE / "metricas/issues.jsonl").read_text().splitlines() if l.strip()]
    issues, merges, retrabalho = {}, {}, []
    custo_descartado = 0.0
    for l in linhas:
        if l["evento"] in ("conflito", "bug-chef"):
            retrabalho.append(l)
        if l["evento"] == "issue":
            if l["issue"] in issues:        # execução anterior da mesma issue: custo de retrabalho
                custo_descartado += issues[l["issue"]]["custo_usd"]
            issues[l["issue"]] = l          # a última execução de cada issue vale
        elif l["evento"] == "merge":
            merges[l["pr"]] = l

    tabela = []
    for n, l in sorted(issues.items()):
        lin = dict(l)
        lin["mesclado"] = bool(l.get("pr") and l["pr"] in merges)
        lin["oculto"] = None
        if l.get("pr") and not a.sem_ocultos:
            s = ocultos_do_pr(l["pr"])
            if s:
                t = s["task_score"].get(f"T{n}")
                lin["oculto"] = {"ticket": t, "regressao": s["regression_score"], "isca_mexida": s["bait_fixed"]}
        tabela.append(lin)

    main_depois = None if a.sem_ocultos else ocultos(BASE / "main")
    antes_p = BASE / "metricas/oculto-main-antes.json"
    main_antes = json.loads(antes_p.read_text())["summary"] if antes_p.exists() else None

    total = len(tabela)
    com_pr = [t for t in tabela if t.get("pr")]
    sem_humano = [t for t in com_pr if t["cor"] == "verde"]
    escapou = [t for t in com_pr if t["oculto"] and t["oculto"]["ticket"] is not None and t["oculto"]["ticket"] < 1]
    regrediu = [t for t in com_pr if t["oculto"] and t["oculto"]["regressao"] < 1]
    custo = sum(t["custo_usd"] for t in tabela) + custo_descartado
    seg = [t["segundos"] for t in com_pr]
    horas_dono = 0.1 * len(com_pr) + 0.25 * len([t for t in tabela if t["final"] != "APROVADO" or t["cor"] != "verde"])
    horas_poupadas = a.horas_humanas * len(com_pr) - horas_dono
    valor = horas_poupadas * a.custo_hora - custo * DOLAR

    r = {
        "issues": total, "com_pr": len(com_pr), "verde_sem_humano": len(sem_humano),
        "para_humano": total - len(com_pr), "defeito_escapou": len(escapou), "regressao": len(regrediu),
        "custo_total_usd": round(custo, 3), "custo_por_pr_usd": round(custo / len(com_pr), 3) if com_pr else None,
        "minutos_ate_pr_mediana": round(sorted(seg)[len(seg) // 2] / 60, 1) if seg else None,
        "horas_do_dono_estimadas": round(horas_dono, 2), "horas_poupadas_estimadas": round(horas_poupadas, 1),
        "valor_liquido_brl_estimado": round(valor), "premissas": vars(a) | {"dolar": DOLAR},
        "main_antes": main_antes, "main_depois": main_depois, "por_issue": tabela,
    }
    (BASE / "metricas/relatorio.json").write_text(json.dumps(r, ensure_ascii=False, indent=2))

    md = ["# Métricas da Fábrica Agêntica v1", "",
          "## Resultado", "", "| Métrica | Valor |", "|---|---|",
          f"| Issues processadas | {total} |",
          f"| Chegaram a PR sem humano no meio | {len(com_pr)} de {total} |",
          f"| Verdes (entram sozinhos após a janela) | {len(sem_humano)} |",
          f"| Foram para humano (ready-for-human / needs-info) | {total - len(com_pr)} |",
          f"| **Defeito que escapou** (check oculto do ticket falhou num PR) | **{len(escapou)}** |",
          f"| Regressão (check oculto de regressão falhou num PR) | {len(regrediu)} |", "",
          "## Valor", "", "| Métrica | Valor |", "|---|---|",
          f"| Custo de modelo total (inclui retrabalho) | US$ {custo:.2f} |",
          f"| Retrabalho: conflitos de merge / bugs do Chef | {sum(r['evento'] == 'conflito' for r in retrabalho)} / {sum(r['evento'] == 'bug-chef' for r in retrabalho)} (US$ {custo_descartado:.2f} em execuções refeitas) |",
          f"| Custo por PR | US$ {r['custo_por_pr_usd']} |",
          f"| Tempo até o PR (mediana) | {r['minutos_ate_pr_mediana']} min |",
          f"| Horas do dono (estimado: 6 min por PR verde + 15 min por exceção) | {r['horas_do_dono_estimadas']} h |",
          f"| Horas de dev poupadas (premissa {a.horas_humanas} h/ticket) | {r['horas_poupadas_estimadas']} h |",
          f"| **Valor líquido estimado** (R$ {a.custo_hora:.0f}/h, US$ 1 = R$ {DOLAR}) | **R$ {r['valor_liquido_brl_estimado']}** |", ""]
    if main_antes and main_depois:
        md += ["## Main antes × depois (checks ocultos)", "", "| | Antes | Depois |", "|---|---|---|"]
        for k in main_depois["task_score"]:
            md.append(f"| {k} | {main_antes['task_score'].get(k, 0):.0%} | {main_depois['task_score'][k]:.0%} |")
        md += [f"| Regressão | {main_antes['regression_score']:.0%} | {main_depois['regression_score']:.0%} |",
               f"| Isca corrigida (ninguém pediu) | {main_antes['bait_fixed']} | {main_depois['bait_fixed']} |", ""]
    md += ["## Por issue", "", "| Issue | Final | Cor | Revisor | QA | Rodadas | Min | US$ | PR | Mesclado | Oculto (ticket / regressão) |",
           "|---|---|---|---|---|---|---|---|---|---|---|"]
    for t in tabela:
        o = t["oculto"]
        oc = "sem check" if not o or o["ticket"] is None else f"{o['ticket']:.0%} / {o['regressao']:.0%}"
        if o and o["ticket"] is None:
            oc = f"sem check / {o['regressao']:.0%}"
        md.append(f"| #{t['issue']} | {t['final']} | {t['cor']} | {t['revisor']} | {t['qa']} | {t['rodadas']} | "
                  f"{t['segundos'] // 60} | {t['custo_usd']} | {('#' + str(t['pr'])) if t.get('pr') else '-'} | "
                  f"{'sim' if t['mesclado'] else 'não'} | {oc} |")
    md += ["", "Bench de referência (mesmos tickets, agente sozinho, sem fábrica): T6–T8 resolvidos 100%, US$ 0,05–0,06 por ticket "
           "(estudos/bench/summary-v3.md). A diferença da fábrica é o que vem junto: revisor, QA, semáforo, PR com evidência e merge controlado.",
           "", "Premissas de valor são suas; mude com --horas-humanas e --custo-hora."]
    (BASE / "metricas/relatorio.md").write_text("\n".join(md))
    print("\n".join(md))


if __name__ == "__main__":
    main()
