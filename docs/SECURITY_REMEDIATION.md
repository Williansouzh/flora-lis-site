# Remediação da auditoria de segurança

As correções de código e configuração da auditoria de 31/07/2026 foram aplicadas.

## Migração obrigatória do MongoDB existente

O Compose agora exige autenticação, keyfile do replica set e contas separadas de aplicação e backup. Os scripts em `mongo-init/` só rodam em volumes novos. **Não reinicie um volume de produção existente com `--auth` antes de criar os usuários**, ou a API ficará indisponível.

1. Faça e valide um backup fora da instância.
2. Defina senhas aleatórias distintas para `MONGO_ROOT_PASSWORD`, `MONGO_APP_PASSWORD` e `MONGO_BACKUP_PASSWORD`.
3. Gere o keyfile no servidor:

   ```sh
   install -d -m 700 /opt/flora-lis/secrets
   openssl rand -base64 756 > /opt/flora-lis/secrets/mongo-keyfile
   chown 999:999 /opt/flora-lis/secrets/mongo-keyfile
   chmod 400 /opt/flora-lis/secrets/mongo-keyfile
   ```

4. Em uma janela de manutenção, crie os usuários equivalentes aos de `mongo-init/01-create-app-users.js` no banco existente, habilite autenticação e valide API e backup.
5. Nunca grave o keyfile ou as senhas no Git. Rotacione-os por procedimento controlado.

## Itens que exigem serviço/processo externo

- Migrar o Mongo para replica set multi-nó ou serviço gerenciado com TLS/PITR.
- Ativar WebAuthn/TOTP para administradores; o 2FA por e-mail agora é fail-closed em produção, mas não é resistente a phishing.
- Configurar WAF/egress allowlist e executar DAST/pentest autenticado.
- Fixar imagens de terceiros por digest após definir o processo automatizado de atualização.
- Configurar restore drills, retenção LGPD, DPA/região do Sentry e resposta a incidentes.

Esses itens não podem ser concluídos exclusivamente por mudança de código sem credenciais, escolhas de provedor e janela operacional.
