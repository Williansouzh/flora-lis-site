/* Executado apenas na inicialização de um volume novo, já autenticado como root. */
const appDb = db.getSiblingDB('flora-lis');

appDb.createUser({
  user: process.env.MONGO_APP_USERNAME,
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'flora-lis' }],
});

appDb.createUser({
  user: process.env.MONGO_BACKUP_USERNAME,
  pwd: process.env.MONGO_BACKUP_PASSWORD,
  roles: [{ role: 'read', db: 'flora-lis' }],
});
