# Remediação da auditoria de segurança

As correções de código e configuração da auditoria de 31/07/2026 foram aplicadas.

## MongoDB de produção

A produção usa MongoDB Atlas por meio de uma única variável obrigatória:

```dotenv
MONGODB_URI=mongodb+srv://usuario:senha@cluster.mongodb.net/flora-lis?retryWrites=true&w=majority
```

O Compose de produção não executa MongoDB local, não cria usuários do banco e não usa keyfile. Autenticação, replica set, TLS e backups devem ser administrados no Atlas.

Controles recomendados no Atlas:

- usuário exclusivo da aplicação com `readWrite` somente no banco `flora-lis`;
- allowlist de rede restrita ao IP de saída da EC2;
- TLS, alertas e backups/PITR habilitados;
- credencial armazenada apenas no `.env` protegido do servidor;
- teste periódico de restauração.

## Itens que exigem serviço/processo externo

- Ativar WebAuthn/TOTP para administradores; o 2FA por e-mail é fail-closed em produção, mas não é resistente a phishing.
- Configurar WAF/egress allowlist e executar DAST/pentest autenticado.
- Fixar imagens de terceiros por digest após definir o processo automatizado de atualização.
- Configurar restore drills, retenção LGPD, DPA/região do Sentry e resposta a incidentes.

Esses itens não podem ser concluídos exclusivamente por mudança de código sem credenciais, escolhas de provedor e janela operacional.
