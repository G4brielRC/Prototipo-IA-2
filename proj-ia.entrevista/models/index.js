const mongoose = require('mongoose');

// ==================== SCHEMAS ====================

// Tabela de Usuários (Collection: usuarios)
const UsuarioSchema = new mongoose.Schema({
    nome: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    senha: { type: String, required: true }, // Em um projeto real, a senha deve ser hasheada
    cargo_inferido: String,
    nivel_inferido: String,
    nivel_confianca: Number,
    entrevistas_passadas: { type: Number, default: 0 },
    entrevistas_contratado: { type: Number, default: 0 },
    nivel_conversacao: String,
    data_criacao: { type: Date, default: Date.now }
});

// Tabela de Entrevistas (Collection: entrevistas)
const EntrevistaSchema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    cargo_entrevista: { type: String, required: true },
    nivel_entrevista: { type: String, required: true },
    data_inicio: { type: Date, default: Date.now },
    data_fim: Date,
    duracao_minutos: Number,
    nota_final: Number,
    avaliacao_final: String,
    pontos_fortes: String,
    pontos_melhoria: String,
});

// Tabela de Interações de Entrevista (Collection: interacoes_entrevista)
const InteracaoEntrevistaSchema = new mongoose.Schema({
    entrevista_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Entrevista', required: true },
    tipo: { type: String, required: true }, // 'pergunta_ia', 'resposta_usuario', 'feedback_ia'
    conteudo: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    analise_sentimento: String,
    pontuacao_resposta: Number,
});

// Tabela de Currículos (Collection: curriculos)
const CurriculoSchema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    conteudo_texto: { type: String, required: true },
    arquivo_path: String,
    data_upload: { type: Date, default: Date.now },
    habilidades_extraidas: String,
    experiencia_anos: Number,
});

// Tabela de Refresh Tokens (Collection: refresh_tokens)
const RefreshTokenSchema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    token: { type: String, required: true, unique: true },
    expira_em: { type: Date, required: true },
});

// ==================== MODELOS ====================

const Usuario = mongoose.model('Usuario', UsuarioSchema, 'usuarios');
const Entrevista = mongoose.model('Entrevista', EntrevistaSchema, 'entrevistas');
const InteracaoEntrevista = mongoose.model('InteracaoEntrevista', InteracaoEntrevistaSchema, 'interacoes_entrevista');
const Curriculo = mongoose.model('Curriculo', CurriculoSchema, 'curriculos');
const RefreshToken = mongoose.model('RefreshToken', RefreshTokenSchema, 'refresh_tokens');

module.exports = {
    Usuario,
    Entrevista,
    InteracaoEntrevista,
    Curriculo,
    RefreshToken
};
