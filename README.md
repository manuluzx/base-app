# Base

App web instalável (PWA) com login e sincronização pelo Supabase. Sem etapa de build: são arquivos estáticos.

- `index.html` visual, `app.js` telas e sincronização, `config.js` endereço do banco e chave pública
- `sw.js` abre o app sem internet, `manifest.webmanifest` nome e ícones
- `servidor/` cópia da função de notificações (roda no Supabase) e do agendamento das 9h

Nenhum dado pessoal fica neste repositório. Nunca coloque aqui a chave secreta (`sb_secret_...` ou `service_role`).
