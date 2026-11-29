/* eslint-disable @typescript-eslint/no-require-imports -- Configuração CommonJS do Metro. */
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const config = getDefaultConfig(__dirname);
// A marca original fica na raiz do monorepo, fora do diretório do app.
config.watchFolders = [...new Set([...config.watchFolders, path.resolve(__dirname, "../..")])];
module.exports = config;
