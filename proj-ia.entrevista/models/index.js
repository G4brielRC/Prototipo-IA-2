const mongoose = require('mongoose');

// ==================== SCHEMAS ====================

// Tabela de Usuários (Collection: usuarios)
const UsuarioSchema = new mongoose.Schema({
    nome: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    senha: { type: String, required: true },
    cargo_inferido: String,
    nivel_inferido: String,
    entrevistas_passadas: { type: Number, default: 0 }, //  conta entrevistas
    desempenho_medio: { type: Number, default: 0 },    //  média das notas
    data_criacao: { type: Date, default: Date.now }
    
});

// Tabela de Entrevistas - SUPER SIMPLIFICADA
const EntrevistaSchema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    cargo_entrevista: { type: String, default: "A ser detectado" },
    nivel_entrevista: { type: String, default: "A ser atribuído" },
    data_inicio: { type: Date, default: Date.now },
    data_fim: Date,
    status: {
        type: String,
        default: "em_andamento",
        enum: ["em_andamento", "finalizada", "cancelada"]
    }
});

// Tabela de Interações
const InteracaoEntrevistaSchema = new mongoose.Schema({
    entrevista_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Entrevista', required: true },
    autor: { type: String, required: true },
    mensagem: { type: String, required: true },
    timestamp: { type: Date, default: Date.now }
});

// Tabela de Feedbacks - TODOS OS DETALHES AQUI
const FeedbackSchema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    entrevista_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Entrevista', required: true },
    cargo: { type: String, required: true },
    nivel: { type: String, required: true },
    nota: { type: String, required: true },
    pontos_fortes: { type: String, required: true },
    pontos_melhoria: { type: String, required: true },
    avaliacao_completa: { type: String, required: true },
    data_criacao: { type: Date, default: Date.now }
});

// Tabela de Refresh Tokens
const RefreshTokenSchema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    token: { type: String, required: true, unique: true },
    expira_em: { type: Date, required: true },
});

// ==================== MODELOS ====================

const Usuario = mongoose.model('Usuario', UsuarioSchema, 'usuarios');
const Entrevista = mongoose.model('Entrevista', EntrevistaSchema, 'entrevistas');
const InteracaoEntrevista = mongoose.model('InteracaoEntrevista', InteracaoEntrevistaSchema, 'interacoes_entrevista');
const Feedback = mongoose.model('Feedback', FeedbackSchema, 'feedbacks');
const RefreshToken = mongoose.model('RefreshToken', RefreshTokenSchema, 'refresh_tokens');

module.exports = {
    Usuario,
    Entrevista,
    InteracaoEntrevista,
    Feedback,
    RefreshToken
};
