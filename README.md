# Sistema Web de Aprovação de Artes — Agência

Plataforma web para aprovar publicações de Instagram (**Feed estático, Carrossel interativo, Reels em vídeo e Stories 9:16**) com seus clientes, exibindo **mockup realista do perfil/grid do Instagram** ao lado da **área em foco** para revisão, comentários e solicitações de ajuste com **texto e imagem de referência**.

Projetado para rodar **100% na sua hospedagem HostGator (cPanel + PHP 8 + MySQL)** sem custos mensais extras, e com **servidor Node.js local espelho** para desenvolver e testar imediatamente no seu PC.

---

## Como rodar localmente agora (Windows)

```powershell
cd F:\agencia-design\aprovacao-web
npm.cmd install
npm.cmd run dev:all
```

- **Painel ADM:** `http://localhost:5173/admin` *(senha padrão local: **`admin123`**)*
- **Portal do Cliente (Demo pronto):** `http://localhost:5173/c/alexsandra-psicologa?t=demo2026token`

---

## Funcionalidades incluídas

### Área do Cliente (`/c/:slug?t=:token`)
- **Isolamento total por cliente:** link privado com token exclusivo (sem precisar criar senha, apenas campo `"O seu nome"`).
- **Mockup realista de iPhone / Instagram fixo na lateral:** exibe foto de perfil (com aro de Stories clicável), bio, link, destaques, abas **Grade / Reels / Stories** e opção **Mostrar estado e número na grade**. Clicar em qualquer miniatura foca imediatamente a publicação correspondente.
- **Publicações dinâmicas:**
  - **Carrossel:** setas, bolinhas, swipe no celular e contador de slides (`1 / 3`).
  - **Reels / Vídeo:** player nativo com Play/Pause e controle de áudio.
  - **Story 9:16:** prévia interativa + visualização em tela cheia estilo Instagram Stories.
- **Fluxo completo de decisão:** mostra data/hora prevista de publicação, legenda copiável, histórico de revisões e botões **Aprovar**, **Pedir ajustes**, **Reprovar** e **Só comentar**.
- **Anexo de imagem nos ajustes:** o cliente pode clicar em **"Anexar imagem de ajuste"** ou simplesmente colar um print com **`Ctrl+V`**.

### Área do ADM (`/admin`)
- **Base de Clientes completa:** cadastro/edição com `@instagram`, nome do perfil, categoria, bio, link da bio, upload de foto de perfil e banner de capa, destaques (highlights), cor da marca, botão **Copiar link do cliente** e regeneração de token.
- **Campanhas / Meses por cliente:** organize aprovações por lote (ex.: `Dezembro 2026`, `Janeiro 2027`).
- **Gestor de Publicações + Prévia do Grid em tempo real:** crie/edite/exclua/reordene peças (Feed, Carrossel multi-slides, Reels MP4/WebM, Story 9:16), veja pedidos de ajuste + imagens anexadas pelo cliente e envie a arte revisada com nota de revisão.

---

## Como publicar na HostGator (Produção)

Consulte o guia passo a passo em [`deploy-hostgator/README-HOSTGATOR.md`](./deploy-hostgator/README-HOSTGATOR.md).
