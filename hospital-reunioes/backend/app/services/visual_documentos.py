"""Valores visuais dos PDFs e dos e-mails num lugar só (issue #2544, ADR 0124).

Cor por papel, peso, raio, fundo e fonte dos modelos Jinja saem daqui, em dois
conjuntos com as mesmas chaves: `ATUAL`, o visual de hoje, e `NUCLEO`, o do
núcleo da marca (`docs/design-system/tokens.json`). A setting
`VISUAL_NOVO_DOCUMENTOS` escolhe o conjunto na hora de renderizar; desligada
(o padrão), sai o de hoje.

Os valores do núcleo estão escritos à mão porque a pasta `docs/` não entra na
imagem do backend (ADR 0124, decisão 3). O `test_visual_documentos.py` compara
cada um com o `tokens.json` e falha quando um diverge.

Nos modelos, a variável global é `visual`: `{{ visual.cor_acao }}`,
`{{ visual.estados.critico.fundo }}`.
"""

import re
from collections.abc import Iterator, Mapping
from typing import Any

from jinja2 import Environment

from app.config import settings

ATUAL: dict[str, Any] = {
    "cor_texto_titulo": "#2B2E7E",
    "cor_superficie_marca": "#2B2E7E",
    "cor_acao": "#2558A0",
    "cor_texto_link": "#2558A0",
    "cor_texto": "#1E293B",
    "cor_texto_secundario": "#64748B",
    "cor_texto_desabilitado": "#94A3B8",
    "cor_texto_sobre_cor": "#FFFFFF",
    "cor_borda_sutil": "#E2E8F0",
    "cor_borda": "#CBD5E1",
    "cor_fundo_tela": "#EDF2F7",
    "cor_superficie": "#FFFFFF",
    "cor_superficie_rebaixada": "#F8FAFC",
    "cor_superficie_selecionada": "#F0F7FF",
    "peso_forte": 700,
    "raio": "10px",
    "raio_pequeno": "8px",
    "fonte": "'Segoe UI', Arial, sans-serif",
    "fonte_reserva": "'Segoe UI', Arial, sans-serif",
    "estados": {
        "critico": {"fundo": "#FEF2F2", "borda": "#FECACA", "texto": "#991B1B"},
        "alerta": {"fundo": "#FFF4DE", "borda": "#FDE68A", "texto": "#7C2D12"},
        "atencao": {"fundo": "#FFFBEB", "borda": "#FDE68A", "texto": "#92400E"},
        "sucesso": {"fundo": "#ECFDF5", "borda": "#A7F3D0", "texto": "#065F46"},
        "informacao": {"fundo": "#EFF6FF", "borda": "#DBEAFE", "texto": "#1E3A8A"},
    },
}

NUCLEO: dict[str, Any] = {
    "cor_texto_titulo": "#252158",
    "cor_superficie_marca": "#252158",
    "cor_acao": "#1E4694",
    "cor_texto_link": "#1E4694",
    "cor_texto": "#151A29",
    "cor_texto_secundario": "#5D6373",
    "cor_texto_desabilitado": "#A6ABB7",
    "cor_texto_sobre_cor": "#FFFFFF",
    "cor_borda_sutil": "#E3E6ED",
    "cor_borda": "#D0D4DE",
    "cor_fundo_tela": "#F9FAFD",
    "cor_superficie": "#FFFFFF",
    "cor_superficie_rebaixada": "#F2F3F8",
    "cor_superficie_selecionada": "#F2F7FF",
    "peso_forte": 400,
    "raio": "12px",
    "raio_pequeno": "8px",
    "fonte": "'HP Simplified', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    "fonte_reserva": "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    "estados": {
        "critico": {"fundo": "#FFE6E3", "borda": "#FFA69B", "texto": "#5D0004"},
        "alerta": {"fundo": "#FFE8DA", "borda": "#FFAA75", "texto": "#4B2000"},
        "atencao": {"fundo": "#FCECBC", "borda": "#E7BC00", "texto": "#392C00"},
        "sucesso": {"fundo": "#E1F2E4", "borda": "#9BD0A8", "texto": "#003918"},
        "informacao": {"fundo": "#E3EDFF", "borda": "#A4C2F6", "texto": "#0A2964"},
    },
}


class _Visual(Mapping):
    """O conjunto que a chave escolhe, lido a cada acesso (a chave pode mudar em teste)."""

    @property
    def novo(self) -> bool:
        """Se a chave está ligada: o modelo que ainda escreve um valor de hoje
        fora do `ATUAL` (um cinza do Tailwind, o degradê) escolhe por aqui."""
        return bool(settings.visual_novo_documentos)

    def _conjunto(self) -> dict[str, Any]:
        return NUCLEO if self.novo else ATUAL

    @property
    def novo(self) -> bool:
        """A chave ligada: o modelo que muda de forma (não só de valor) pergunta aqui."""
        return settings.visual_novo_documentos

    @property
    def url_fonte(self) -> str:
        """Endereço absoluto da HP Simplified que o front serve (ADR 0124, decisão 4)."""
        return f"{settings.frontend_url.rstrip('/')}/fonts/HPSimplified_Rg.ttf"

    def __getitem__(self, chave: str) -> Any:
        return self._conjunto()[chave]

    def __getattr__(self, chave: str) -> Any:
        try:
            return self[chave]
        except KeyError as erro:
            raise AttributeError(chave) from erro

    def __iter__(self) -> Iterator[str]:
        return iter(self._conjunto())

    def __len__(self) -> int:
        return len(self._conjunto())


VISUAL = _Visual()

# O desenho do fluxograma do POP (ADR 0024) é gravado na Versão com as cores do
# gabarito do PRD #210, escritas no `svg.ts` do front. No PDF, com a chave
# ligada, cada cor do gabarito vira o papel equivalente do núcleo, e o peso do
# texto cai para o do núcleo (issue #2550).
_PAPEL_DA_COR_DO_FLUXOGRAMA: dict[str, tuple[str, ...]] = {
    "#2B2E7E": ("cor_superficie_marca",),
    "#FFFFFF": ("cor_superficie",),
    "#1E293B": ("cor_texto",),
    "#0F172A": ("cor_texto",),
    "#475569": ("cor_texto_secundario",),
    "#64748B": ("cor_texto_secundario",),
    "#94A3B8": ("cor_texto_desabilitado",),
    "#CBD5E1": ("cor_borda",),
    "#C7CBE8": ("cor_borda",),
    "#E2E8F0": ("cor_borda_sutil",),
    "#F1F5F9": ("cor_superficie_rebaixada",),
    "#EEF0FB": ("cor_superficie_selecionada",),
    "#FFF9EF": ("estados", "atencao", "fundo"),
    "#F2C078": ("estados", "atencao", "borda"),
    "#7A4E12": ("estados", "atencao", "texto"),
    "#E8F6EE": ("estados", "sucesso", "fundo"),
    "#88D7A4": ("estados", "sucesso", "fundo"),
    "#A9DEC2": ("estados", "sucesso", "borda"),
    "#5FBE8A": ("estados", "sucesso", "borda"),
    "#1F7A4D": ("estados", "sucesso", "texto"),
    "#14532D": ("estados", "sucesso", "texto"),
    "#FDEEEE": ("estados", "critico", "fundo"),
    "#F3BFBF": ("estados", "critico", "borda"),
    "#B4443E": ("estados", "critico", "texto"),
}


def _valor(caminho: tuple[str, ...]) -> str:
    valor: Any = VISUAL
    for chave in caminho:
        valor = valor[chave]
    return valor


def desenho_no_visual(svg: str) -> str:
    """O SVG do fluxograma com as cores e o peso do conjunto que a chave escolhe.

    Desligada, sai como foi gravado. Ligada, cada cor do gabarito vira a do
    papel no núcleo e todo `font-weight` vira o peso do núcleo.
    """
    if not VISUAL.novo or not svg:
        return svg

    def _cor(achado: re.Match) -> str:
        caminho = _PAPEL_DA_COR_DO_FLUXOGRAMA.get(achado.group(0).upper())
        return _valor(caminho) if caminho else achado.group(0)

    svg = re.sub(r"#[0-9A-Fa-f]{6}\b", _cor, svg)
    return re.sub(r'font-weight="\d+"', f'font-weight="{VISUAL.peso_forte}"', svg)


def registrar(env: Environment) -> Environment:
    """Põe os valores visuais como a variável global `visual` do ambiente Jinja."""
    env.globals["visual"] = VISUAL
    env.filters["desenho_no_visual"] = desenho_no_visual
    return env
