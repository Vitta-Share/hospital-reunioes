#!/usr/bin/env python3
"""
Gera os templates HTML de email do Supabase Auth.
Executar a partir da raiz do projeto: python3 supabase/templates/generate_templates.py
Escreve em supabase/templates/ (consumido pelo Supabase CLI em dev local)
e em frontend/public/email-templates/ (servido como asset do Next.js em produção,
referenciado pelas envs MAILER_TEMPLATES_* no GoTrue self-hosted).
"""

from pathlib import Path

TEMPLATES_DIR = Path(__file__).parent
FRONTEND_TEMPLATES_DIR = Path(__file__).resolve().parents[2] / "frontend" / "public" / "email-templates"

# Logo servida como URL pública (não base64) pra manter o HTML ~10KB e evitar que
# o Gmail clipe a mensagem com "View entire message" quando ultrapassa 102KB.
# O PNG original vive em backend/app/static/images/logo_hospital_email.png e é
# copiado para frontend/public/email-templates/logo-email.png como parte do commit.
LOGO_URL = "https://app.hospitalsaomatheus.cloud/email-templates/logo-email.png"

FONTE_URL = "https://app.hospitalsaomatheus.cloud/fonts/HPSimplified_Rg.ttf"

# Valores do núcleo da marca (ADR 0124), os mesmos do `NUCLEO` de
# backend/app/services/visual_documentos.py. Escritos à mão porque este script
# roda fora do backend; o tests/test_emails_de_acesso_visual.py do backend
# confere que o HTML gerado usa os valores de lá.
FONTE = "'HP Simplified', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif"
COR_TEXTO_TITULO = "#252158"
COR_SUPERFICIE_MARCA = "#252158"
COR_ACAO = "#1E4694"
COR_TEXTO_LINK = "#1E4694"
COR_TEXTO = "#151A29"
COR_TEXTO_SECUNDARIO = "#5D6373"
COR_TEXTO_SOBRE_COR = "#FFFFFF"
COR_BORDA_SUTIL = "#E3E6ED"
COR_FUNDO_TELA = "#F9FAFD"
COR_SUPERFICIE = "#FFFFFF"
COR_SUPERFICIE_REBAIXADA = "#F2F3F8"
PESO_FORTE = 400
RAIO = "12px"


def base_html(title: str, subtitle: str, body: str) -> str:
    # O subtítulo vai em caixa alta no texto, e não só pelo CSS: há cliente de
    # e-mail que ignora text-transform (ADR 0080), como no email_base.html.
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title}</title>
  <style>@font-face{{font-family:'HP Simplified';src:url('{FONTE_URL}') format('truetype');font-weight:400;font-style:normal;}}</style>
</head>
<body style="margin:0;padding:0;background:{COR_FUNDO_TELA};font-family:{FONTE};">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:{COR_FUNDO_TELA};padding:32px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:{COR_SUPERFICIE};border-radius:{RAIO};overflow:hidden;">

          <!-- Faixa de cor no topo -->
          <tr>
            <td style="background:{COR_SUPERFICIE_MARCA};height:5px;font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Header com logo -->
          <tr>
            <td style="background:{COR_SUPERFICIE};padding:32px 40px 24px;text-align:center;border-bottom:1px solid {COR_BORDA_SUTIL};">
              <img src="{LOGO_URL}" alt="Hospital São Matheus" width="160" style="max-width:160px;height:auto;display:block;margin:0 auto;" />
              <p style="color:{COR_TEXTO_SECUNDARIO};margin:10px 0 0;font-size:12px;font-weight:{PESO_FORTE};letter-spacing:.8px;text-transform:uppercase;">
                {subtitle.upper()}
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 40px 32px;background:{COR_SUPERFICIE};">
              {body}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:{COR_SUPERFICIE_REBAIXADA};border-top:1px solid {COR_BORDA_SUTIL};padding:20px 40px;text-align:center;">
              <p style="color:{COR_TEXTO_SECUNDARIO};font-size:12px;margin:0;line-height:1.6;">
                Hospital São Matheus, Sistema de Gestão de Reuniões<br/>
                Este email foi enviado automaticamente. Por favor, não responda.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def btn(text: str, url: str) -> str:
    # Botão sólido na cor de ação e texto em maiúsculas pelo upper(), que
    # converte o acento (a mesma regra da macro rotulo_do_botao do backend, #2646).
    return f"""<table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:8px 0 32px;">
        <a href="{url}"
           style="display:inline-block;background-color:{COR_ACAO};color:{COR_TEXTO_SOBRE_COR};font-size:16px;font-weight:{PESO_FORTE};text-decoration:none;padding:16px 40px;border-radius:{RAIO};letter-spacing:.2px;">
          {text.upper()}
        </a>
      </td>
    </tr>
  </table>"""


def info_box(lines: list[str]) -> str:
    items = "".join(
        f'<p style="color:{COR_TEXTO_SECUNDARIO};font-size:13px;margin:0 0 {"8" if i < len(lines)-1 else "0"}px;">{line}</p>'
        for i, line in enumerate(lines)
    )
    return f"""<table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td style="background:{COR_SUPERFICIE_REBAIXADA};border:1px solid {COR_BORDA_SUTIL};border-radius:{RAIO};padding:20px 24px;">
        {items}
      </td>
    </tr>
  </table>"""


def fallback_link(url: str) -> str:
    return f"""<p style="color:{COR_TEXTO_SECUNDARIO};font-size:12px;margin:20px 0 0;line-height:1.5;">
    Se o botão não funcionar, copie e cole este link no navegador:<br/>
    <a href="{url}" style="color:{COR_TEXTO_LINK};word-break:break-all;">{url}</a>
  </p>"""


def titulo(texto: str) -> str:
    return f"""<h1 style="color:{COR_TEXTO_TITULO};font-size:22px;font-weight:{PESO_FORTE};margin:0 0 8px;">
    {texto}
  </h1>"""


def paragrafo(texto: str) -> str:
    return f"""<p style="color:{COR_TEXTO_SECUNDARIO};font-size:15px;line-height:1.6;margin:0 0 28px;">
    {texto}
  </p>"""


def forte(texto: str) -> str:
    return f"<strong style='color:{COR_TEXTO};font-weight:{PESO_FORTE};'>{texto}</strong>"


# ── recovery.html ────────────────────────────────────────────────────────────
# Usa token_hash + verifyOtp em vez de ConfirmationURL para ir DIRETO para a
# tela de redefinir senha sem passar pelo /auth/v1/verify do GoTrue (que usa
# implicit flow com tokens no hash, incompatível com route handler server-side).
_recovery_link = "{{ .SiteURL }}/reset-password/update?token_hash={{ .TokenHash }}&type=recovery"
recovery_body = f"""
  {titulo("Redefinir sua senha")}
  {paragrafo(
        "Recebemos uma solicitação para redefinir a senha da sua conta no Hospital São Matheus."
        " Clique no botão abaixo para criar uma nova senha."
    )}
  {btn("Redefinir minha Senha", _recovery_link)}
  {info_box([
      forte("Validade do link:") + " 1 hora a partir do envio.",
      forte("Não solicitou isso?") + " Ignore este email. Sua senha permanece a mesma.",
  ])}
  {fallback_link(_recovery_link)}
"""

# ── confirmation.html ────────────────────────────────────────────────────────
confirmation_body = f"""
  {titulo("Confirme seu endereço de email")}
  {paragrafo(
        "Clique no botão abaixo para confirmar seu email e ativar o acesso à plataforma"
        " de gestão de reuniões do Hospital São Matheus."
    )}
  {btn("Confirmar meu Email", "{{ .ConfirmationURL }}")}
  {info_box([
      forte("Validade do link:") + " 24 horas a partir do cadastro.",
      forte("Não solicitou o cadastro?") + " Ignore este email. Nenhuma conta será criada.",
  ])}
  {fallback_link("{{ .ConfirmationURL }}")}
"""

# ── magic_link.html ───────────────────────────────────────────────────────────
magic_link_body = f"""
  {titulo("Seu link de acesso")}
  {paragrafo(
        "Clique no botão abaixo para entrar na plataforma sem precisar de senha."
        " O link é de uso único e expira em 1 hora."
    )}
  {btn("Entrar na Plataforma", "{{ .ConfirmationURL }}")}
  {info_box([
      forte("Uso único:") + " Este link funciona apenas uma vez.",
      forte("Não solicitou?") + " Ignore este email. Sua conta está segura.",
  ])}
  {fallback_link("{{ .ConfirmationURL }}")}
"""

# ── invite.html ───────────────────────────────────────────────────────────────
invite_body = f"""
  {titulo("Você foi convidado")}
  {paragrafo(
        "Você recebeu um convite para acessar a plataforma de gestão de reuniões"
        " do Hospital São Matheus. Clique no botão abaixo para criar sua conta e entrar."
    )}
  {btn("Aceitar Convite e Criar Conta", "{{ .ConfirmationURL }}")}
  {info_box([
      forte("Validade do convite:") + " 24 horas.",
      forte("Não esperava este convite?") + " Ignore este email com segurança.",
  ])}
  {fallback_link("{{ .ConfirmationURL }}")}
"""


def gerar() -> dict[str, str]:
    """O HTML de cada e-mail de acesso, pelo nome do arquivo."""
    return {
        "recovery.html": base_html(
            "Redefinir senha, Hospital São Matheus",
            "Segurança da Conta",
            recovery_body,
        ),
        "confirmation.html": base_html(
            "Confirme seu email, Hospital São Matheus",
            "Confirmação de Email",
            confirmation_body,
        ),
        "magic_link.html": base_html(
            "Seu link de acesso, Hospital São Matheus",
            "Acesso à Plataforma",
            magic_link_body,
        ),
        "invite.html": base_html(
            "Você foi convidado, Hospital São Matheus",
            "Convite de Acesso",
            invite_body,
        ),
    }


if __name__ == "__main__":
    FRONTEND_TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)

    for filename, content in gerar().items():
        for output_dir in (TEMPLATES_DIR, FRONTEND_TEMPLATES_DIR):
            path = output_dir / filename
            path.write_text(content, encoding="utf-8")
            rel = path.relative_to(Path(__file__).resolve().parents[2])
            print(f"✓ {rel} ({len(content)} bytes)")

    print("\nTodos os templates gerados com sucesso!")
