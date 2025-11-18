const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const { Usuario, Entrevista, InteracaoEntrevista, Curriculo, RefreshToken } = require('./models');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ia_entrevista_tcc';

// Conectar ao banco de dados MongoDB
async function connectDb() {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('✓ Conectado ao banco de dados MongoDB.');
    } catch (err) {
        console.error('ERRO: Não foi possível conectar ao banco de dados MongoDB.', err.message);
        process.exit(1);
    }
}

// Middleware
app.use(cors());
app.use(bodyParser.json());

// ==================== ROTAS ====================

// Rota de teste
app.get('/', (req, res) => {
    res.json({ 
        mensagem: 'API de IA de Entrevistas está funcionando!',
        versao: '2.0.0 (MongoDB)',
        endpoints: [
            'POST /api/users/register',
            'PUT /api/users/:id/profile',
            'GET /api/users/:id',
            'POST /api/interviews/start',
            'POST /api/interviews/:id/interact',
            'PUT /api/interviews/:id/finish',
            'GET /api/users/:id/interviews',
            'GET /api/interviews/:id/interactions'
        ]
    });
});

// ========== USUÁRIOS ==========

// Registrar novo usuário
app.post('/api/users/register', async (req, res) => {
    const { 
        nome, email, senha, 
        nivel_confianca, entrevistas_passadas, 
        entrevistas_contratado, nivel_conversacao 
    } = req.body;

    if (!nome || !email || !senha) {
        return res.status(400).json({ erro: 'Campos obrigatórios: nome, email, senha.' });
    }

    try {
        const novoUsuario = new Usuario({
            nome, email, senha, 
            nivel_confianca: nivel_confianca || null, 
            entrevistas_passadas: entrevistas_passadas || 0, 
            entrevistas_contratado: entrevistas_contratado || 0, 
            nivel_conversacao: nivel_conversacao || null,
        });

        const usuarioSalvo = await novoUsuario.save();

        res.status(201).json({ 
            mensagem: 'Usuário registrado com sucesso!', 
            usuario: { 
                id: usuarioSalvo._id, 
                nome: usuarioSalvo.nome, 
                email: usuarioSalvo.email 
            } 
        });
    } catch (err) {
        if (err.code === 11000) { // Erro de chave duplicada (email)
            return res.status(409).json({ erro: 'Usuário com este email já existe.' });
        }
        console.error('Erro ao registrar usuário:', err.message);
        res.status(500).json({ erro: 'Erro interno ao registrar usuário.' });
    }
});

// Atualizar perfil do usuário (cargo e nível inferidos pela IA)
app.put('/api/users/:id/profile', async (req, res) => {
    const id = req.params.id;
    const { cargo_inferido, nivel_inferido } = req.body;

    if (!cargo_inferido || !nivel_inferido) {
        return res.status(400).json({ erro: 'Campos obrigatórios: cargo_inferido, nivel_inferido.' });
    }

    try {
        const resultado = await Usuario.findByIdAndUpdate(
            id, 
            { cargo_inferido, nivel_inferido }, 
            { new: true }
        );

        if (!resultado) {
            return res.status(404).json({ erro: 'Usuário não encontrado.' });
        }
        res.json({ mensagem: 'Perfil atualizado com sucesso!' });
    } catch (err) {
        console.error('Erro ao atualizar perfil:', err.message);
        res.status(500).json({ erro: 'Erro interno ao atualizar perfil.' });
    }
});

// Buscar usuário por ID
app.get('/api/users/:id', async (req, res) => {
    const id = req.params.id;
    
    try {
        const usuario = await Usuario.findById(id).select('-senha'); // Exclui a senha
        
        if (!usuario) {
            return res.status(404).json({ erro: 'Usuário não encontrado.' });
        }
        
        res.json({ usuario });
    } catch (err) {
        console.error('Erro ao buscar usuário:', err.message);
        res.status(500).json({ erro: 'Erro interno ao buscar usuário.' });
    }
});

// ========== ENTREVISTAS ==========

// Iniciar nova entrevista
app.post('/api/interviews/start', async (req, res) => {
    const { usuario_id, cargo_entrevista, nivel_entrevista } = req.body;

    if (!usuario_id || !cargo_entrevista || !nivel_entrevista) {
        return res.status(400).json({ 
            erro: 'Campos obrigatórios: usuario_id, cargo_entrevista, nivel_entrevista.' 
        });
    }

    try {
        const novaEntrevista = new Entrevista({
            usuario_id,
            cargo_entrevista,
            nivel_entrevista,
        });

        const entrevistaSalva = await novaEntrevista.save();

        res.status(201).json({ 
            mensagem: 'Entrevista iniciada com sucesso!', 
            entrevista_id: entrevistaSalva._id 
        });
    } catch (err) {
        console.error('Erro ao iniciar entrevista:', err.message);
        res.status(500).json({ erro: 'Erro interno ao iniciar entrevista.' });
    }
});

// Registrar interação na entrevista
app.post('/api/interviews/:id/interact', async (req, res) => {
    const entrevista_id = req.params.id;
    const { tipo, conteudo, analise_sentimento, pontuacao_resposta } = req.body;

    if (!tipo || !conteudo) {
        return res.status(400).json({ erro: 'Campos obrigatórios: tipo, conteudo.' });
    }

    try {
        const novaInteracao = new InteracaoEntrevista({
            entrevista_id,
            tipo,
            conteudo,
            analise_sentimento: analise_sentimento || null,
            pontuacao_resposta: pontuacao_resposta || null,
        });

        const interacaoSalva = await novaInteracao.save();

        res.status(201).json({ 
            mensagem: 'Interação registrada com sucesso!', 
            interacao_id: interacaoSalva._id 
        });
    } catch (err) {
        console.error('Erro ao registrar interação:', err.message);
        res.status(500).json({ erro: 'Erro interno ao registrar interação.' });
    }
});

// Finalizar entrevista com avaliação
app.put('/api/interviews/:id/finish', async (req, res) => {
    const entrevista_id = req.params.id;
    const { nota_final, avaliacao_final, pontos_fortes, pontos_melhoria, duracao_minutos } = req.body;

    try {
        const resultado = await Entrevista.findByIdAndUpdate(
            entrevista_id,
            {
                data_fim: new Date(),
                duracao_minutos: duracao_minutos || null,
                nota_final: nota_final || null,
                avaliacao_final: avaliacao_final || null,
                pontos_fortes: pontos_fortes || null,
                pontos_melhoria: pontos_melhoria || null,
            },
            { new: true }
        );

        if (!resultado) {
            return res.status(404).json({ erro: 'Entrevista não encontrada.' });
        }
        res.json({ mensagem: 'Entrevista finalizada com sucesso!' });
    } catch (err) {
        console.error('Erro ao finalizar entrevista:', err.message);
        res.status(500).json({ erro: 'Erro interno ao finalizar entrevista.' });
    }
});

// Listar todas as entrevistas de um usuário
app.get('/api/users/:id/interviews', async (req, res) => {
    const usuario_id = req.params.id;
    
    try {
        const entrevistas = await Entrevista.find({ usuario_id })
            .sort({ data_inicio: -1 });
        
        res.json({ entrevistas });
    } catch (err) {
        console.error('Erro ao buscar entrevistas:', err.message);
        res.status(500).json({ erro: 'Erro interno ao buscar entrevistas.' });
    }
});

// Listar interações de uma entrevista específica
app.get('/api/interviews/:id/interactions', async (req, res) => {
    const entrevista_id = req.params.id;
    
    try {
        const interacoes = await InteracaoEntrevista.find({ entrevista_id })
            .sort({ timestamp: 1 });
        
        res.json({ interacoes });
    } catch (err) {
        console.error('Erro ao buscar interações:', err.message);
        res.status(500).json({ erro: 'Erro interno ao buscar interações.' });
    }
});

// ========== CURRÍCULOS (OPCIONAL) ==========

// Upload de currículo
app.post('/api/users/:id/curriculum', async (req, res) => {
    const usuario_id = req.params.id;
    const { conteudo_texto, arquivo_path, habilidades_extraidas, experiencia_anos } = req.body;

    if (!conteudo_texto) {
        return res.status(400).json({ erro: 'Campo obrigatório: conteudo_texto.' });
    }

    try {
        const novoCurriculo = new Curriculo({
            usuario_id,
            conteudo_texto,
            arquivo_path: arquivo_path || null,
            habilidades_extraidas: habilidades_extraidas || null,
            experiencia_anos: experiencia_anos || null,
        });

        const curriculoSalvo = await novoCurriculo.save();

        res.status(201).json({ 
            mensagem: 'Currículo salvo com sucesso!', 
            curriculo_id: curriculoSalvo._id 
        });
    } catch (err) {
        console.error('Erro ao salvar currículo:', err.message);
        res.status(500).json({ erro: 'Erro interno ao salvar currículo.' });
    }
});

// Iniciar a conexão com o banco de dados e depois o servidor Express
connectDb().then(() => {
    app.listen(PORT, () => {
        console.log(`\n${'='.repeat(50)}`);
        console.log(`🚀 API de IA de Entrevistas rodando em http://localhost:${PORT}`);
        console.log(`${'='.repeat(50)}\n`);
    });
});

// Fechar conexão com o banco ao encerrar o servidor
process.on('SIGINT', async () => {
    try {
        await mongoose.connection.close();
        console.log('\n✓ Conexão com banco de dados MongoDB fechada.');
        process.exit(0);
    } catch (err) {
        console.error('Erro ao fechar conexão com MongoDB:', err.message);
        process.exit(1);
    }
});
