"""A operação única que gera PDF no app (issue #2494).

Ata, POP, relatório e cartaz da Ouvidoria, Termo e os documentos do Núcleo
montam o html e passam aqui com os arquivos locais que o template usa (logo,
fonte). A guarda do `url_fetcher` (`pdf_url_fetcher`) é desta operação: recusa
`file://` fora da lista e host privado, e vai no construtor do `HTML`, que é
quem busca os recursos (no `write_pdf` ela seria descartada em silêncio, issue
#625). Um teste confere que o app chama o WeasyPrint só daqui.
"""

from __future__ import annotations

import io
from collections.abc import Iterable

from app.services.pdf_url_fetcher import criar_pdf_url_fetcher


def gerar_pdf(html: str, arquivos_permitidos: Iterable[str | None] = ()) -> bytes:
    """Os bytes do PDF do `html`. `arquivos_permitidos` são as URIs `file://`
    que o template pode carregar, no casamento exato da guarda; `None` (asset
    que não existe no disco) é ignorado. Sem lista, todo `file://` é recusado.
    """
    # Lazy: o WeasyPrint exige libs nativas (glib/pango) que não existem em todo
    # ambiente de teste; só quem gera PDF de fato paga o import.
    from weasyprint import HTML

    permitidos = frozenset(uri for uri in arquivos_permitidos if uri)
    alvo = io.BytesIO()
    HTML(string=html, url_fetcher=criar_pdf_url_fetcher(permitidos)).write_pdf(target=alvo)
    return alvo.getvalue()
