const mongoose = require('mongoose');

const connectMongo = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI doit être configuré pour démarrer l’API.');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connecté à MongoDB pour les commentaires');
};

module.exports = connectMongo;