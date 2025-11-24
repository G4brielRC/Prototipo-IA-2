const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const mongoose = require("mongoose");
const {
  Usuario,
  Entrevista,
  InteracaoEntrevista,
  Feedback,
  Curriculo,
  RefreshToken,
} = require("./models");

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/ia_entrevista_tcc";

// Conectar ao banco de dados MongoDB
async function connectDb() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log("✓ Conectado ao banco de dados MongoDB.");
  } catch (err) {
    console.error(
      "ERRO: Não foi possível conectar ao banco de dados MongoDB.",
      err.message
    );
    process.exit(1);
  }
}

// Middleware
app.use(cors());
app.use(bodyParser.json());

// ==================== FUNÇÕES AUXILIARES ====================

// Atualizar desempenho do usuário
async function atualizarDesempenhoUsuario(usuario_id) {
  try {
    // Buscar todas as entrevistas finalizadas do usuário
    const entrevistas = await Entrevista.find({
      usuario_id: usuario_id,
      status: "finalizada",
    });

    // Buscar todos os feedbacks do usuário para pegar as notas
    const feedbacks = await Feedback.find({ usuario_id: usuario_id });

    if (feedbacks.length > 0) {
      // Calcular média das notas
      const somaNotas = feedbacks.reduce((total, feedback) => {
        const nota = parseFloat(feedback.nota) || 0;
        return total + nota;
      }, 0);

      const desempenhoMedio = somaNotas / feedbacks.length;

      // Atualizar usuário
      await Usuario.findByIdAndUpdate(usuario_id, {
        entrevistas_passadas: entrevistas.length,
        desempenho_medio: Math.round(desempenhoMedio * 10) / 10, // Arredonda para 1 casa decimal
      });

      console.log(
        `📊 Desempenho atualizado: Usuário ${usuario_id} - Média: ${desempenhoMedio.toFixed(
          1
        )}`
      );
    }
  } catch (err) {
    console.error("❌ Erro ao atualizar desempenho:", err.message);
  }
}

// ==================== ROTAS ====================

// Rota de teste
app.get("/", (req, res) => {
  res.json({
    mensagem: "API de IA de Entrevistas está funcionando!",
    versao: "3.0.0 (Nova Estrutura de Dados)",
    endpoints: [
      "POST /api/users/register",
      "PUT /api/users/:id/profile",
      "GET /api/users/:id",
      "POST /api/interviews/start",
      "PUT /api/interviews/:id/update",
      "POST /api/interviews/:id/interact",
      "PUT /api/interviews/:id/finish",
      "GET /api/users/:id/interviews",
      "GET /api/interviews/:id/interactions",
      "POST /api/feedbacks/save",
    ],
  });
});

// ========== USUÁRIOS ==========

// Registrar novo usuário
app.post("/api/users/register", async (req, res) => {
  const {
    nome,
    email,
    senha,
    nivel_confianca,
    entrevistas_passadas,
    entrevistas_contratado,
    nivel_conversacao,
  } = req.body;

  if (!nome || !email || !senha) {
    return res
      .status(400)
      .json({ erro: "Campos obrigatórios: nome, email, senha." });
  }

  try {
    const novoUsuario = new Usuario({
      nome,
      email,
      senha,
      nivel_confianca: nivel_confianca || null,
      entrevistas_passadas: entrevistas_passadas || 0,
      entrevistas_contratado: entrevistas_contratado || 0,
      nivel_conversacao: nivel_conversacao || null,
    });

    const usuarioSalvo = await novoUsuario.save();

    res.status(201).json({
      mensagem: "Usuário registrado com sucesso!",
      usuario: {
        id: usuarioSalvo._id,
        nome: usuarioSalvo.nome,
        email: usuarioSalvo.email,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ erro: "Usuário com este email já existe." });
    }
    console.error("Erro ao registrar usuário:", err.message);
    res.status(500).json({ erro: "Erro interno ao registrar usuário." });
  }
});

// Atualizar perfil do usuário
app.put("/api/users/:id/profile", async (req, res) => {
  const id = req.params.id;
  const { cargo_inferido, nivel_inferido } = req.body;

  if (!cargo_inferido || !nivel_inferido) {
    return res
      .status(400)
      .json({ erro: "Campos obrigatórios: cargo_inferido, nivel_inferido." });
  }

  try {
    const resultado = await Usuario.findByIdAndUpdate(
      id,
      { cargo_inferido, nivel_inferido },
      { new: true }
    );

    if (!resultado) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }
    res.json({ mensagem: "Perfil atualizado com sucesso!" });
  } catch (err) {
    console.error("Erro ao atualizar perfil:", err.message);
    res.status(500).json({ erro: "Erro interno ao atualizar perfil." });
  }
});

// Buscar usuário por ID
app.get("/api/users/:id", async (req, res) => {
  const id = req.params.id;

  try {
    const usuario = await Usuario.findById(id).select("-senha");

    if (!usuario) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    res.json({ usuario });
  } catch (err) {
    console.error("Erro ao buscar usuário:", err.message);
    res.status(500).json({ erro: "Erro interno ao buscar usuário." });
  }
});

// ========== ROTA PARA ATUALIZAR DESEMPENHO (OPCIONAL) ==========

// Rota para atualizar desempenho de um usuário específico
app.put('/api/users/:id/update-performance', async (req, res) => {
    const usuario_id = req.params.id;

    try {
        await atualizarDesempenhoUsuario(usuario_id);
        
        const usuario = await Usuario.findById(usuario_id);
        res.json({
            mensagem: 'Desempenho atualizado com sucesso!',
            usuario: {
                id: usuario._id,
                nome: usuario.nome,
                entrevistas_passadas: usuario.entrevistas_passadas,
                desempenho_medio: usuario.desempenho_medio
            }
        });
    } catch (err) {
        console.error('Erro ao atualizar desempenho:', err.message);
        res.status(500).json({ erro: 'Erro interno ao atualizar desempenho.' });
    }
});

// ========== ENTREVISTAS ==========

// Iniciar nova entrevista
app.post("/api/interviews/start", async (req, res) => {
  const { usuario_id } = req.body;

  if (!usuario_id) {
    return res.status(400).json({
      erro: "Campo obrigatório: usuario_id.",
    });
  }

  try {
    const novaEntrevista = new Entrevista({
      usuario_id,
      status: "em_andamento",
    });

    const entrevistaSalva = await novaEntrevista.save();

    res.status(201).json({
      mensagem: "Entrevista iniciada com sucesso!",
      entrevista_id: entrevistaSalva._id,
    });
  } catch (err) {
    console.error("Erro ao iniciar entrevista:", err.message);
    res.status(500).json({ erro: "Erro interno ao iniciar entrevista." });
  }
});

// Atualizar cargo e nível da entrevista (após detecção)
app.put("/api/interviews/:id/update", async (req, res) => {
  const entrevista_id = req.params.id;
  const { cargo_detectado, nivel_atribuido } = req.body;

  if (!cargo_detectado || !nivel_atribuido) {
    return res.status(400).json({
      erro: "Campos obrigatórios: cargo_detectado, nivel_atribuido.",
    });
  }

  try {
    const resultado = await Entrevista.findByIdAndUpdate(
      entrevista_id,
      {
        cargo_entrevista: cargo_detectado,
        nivel_entrevista: nivel_atribuido,
      },
      { new: true }
    );

    if (!resultado) {
      return res.status(404).json({ erro: "Entrevista não encontrada." });
    }

    res.json({
      mensagem: "Cargo e nível atualizados com sucesso!",
      entrevista: {
        id: resultado._id,
        cargo_entrevista: resultado.cargo_entrevista,
        nivel_entrevista: resultado.nivel_entrevista,
      },
    });
  } catch (err) {
    console.error("Erro ao atualizar entrevista:", err.message);
    res.status(500).json({ erro: "Erro interno ao atualizar entrevista." });
  }
});

// Registrar interação na entrevista (SEM análise de sentimento e pontuação)
app.post("/api/interviews/:id/interact", async (req, res) => {
  const entrevista_id = req.params.id;
  const { tipo, conteudo } = req.body;

  if (!tipo || !conteudo) {
    return res
      .status(400)
      .json({ erro: "Campos obrigatórios: tipo, conteudo." });
  }

  try {
    const novaInteracao = new InteracaoEntrevista({
      entrevista_id,
      tipo,
      conteudo,
    });

    const interacaoSalva = await novaInteracao.save();

    res.status(201).json({
      mensagem: "Interação registrada com sucesso!",
      interacao_id: interacaoSalva._id,
    });
  } catch (err) {
    console.error("Erro ao registrar interação:", err.message);
    res.status(500).json({ erro: "Erro interno ao registrar interação." });
  }
});

// Finalizar entrevista com avaliação - NOVA ESTRUTURA
app.put("/api/interviews/:id/finish", async (req, res) => {
  const entrevista_id = req.params.id;
  const { avaliacao_final, pontos_fortes, pontos_melhoria, duracao_minutos } =
    req.body;

  try {
    const resultado = await Entrevista.findByIdAndUpdate(
      entrevista_id,
      {
        data_fim: new Date(),
        duracao_minutos: duracao_minutos || null,
        avaliacao_final: avaliacao_final || null,
        pontos_fortes: pontos_fortes || [],
        pontos_melhoria: pontos_melhoria || [],
        status: "finalizada",
      },
      { new: true }
    );

    if (!resultado) {
      return res.status(404).json({ erro: "Entrevista não encontrada." });
    }

    res.json({
      mensagem: "Entrevista finalizada com sucesso!",
      entrevista: {
        id: resultado._id,
        cargo_entrevista: resultado.cargo_entrevista,
        nivel_entrevista: resultado.nivel_entrevista,
        avaliacao_final: resultado.avaliacao_final,
        status: resultado.status,
      },
    });
  } catch (err) {
    console.error("Erro ao finalizar entrevista:", err.message);
    res.status(500).json({ erro: "Erro interno ao finalizar entrevista." });
  }
});

// Listar todas as entrevistas de um usuário
app.get("/api/users/:id/interviews", async (req, res) => {
  const usuario_id = req.params.id;

  try {
    const entrevistas = await Entrevista.find({ usuario_id }).sort({
      data_inicio: -1,
    });

    res.json({ entrevistas });
  } catch (err) {
    console.error("Erro ao buscar entrevistas:", err.message);
    res.status(500).json({ erro: "Erro interno ao buscar entrevistas." });
  }
});

// Listar interações de uma entrevista específica
app.get("/api/interviews/:id/interactions", async (req, res) => {
  const entrevista_id = req.params.id;

  try {
    const interacoes = await InteracaoEntrevista.find({ entrevista_id }).sort({
      timestamp: 1,
    });

    res.json({ interacoes });
  } catch (err) {
    console.error("Erro ao buscar interações:", err.message);
    res.status(500).json({ erro: "Erro interno ao buscar interações." });
  }
});

// ========== FEEDBACKS ==========

// Salvar feedback completo da entrevista - VERSÃO CORRIGIDA
app.post("/api/feedbacks/save", async (req, res) => {
  const {
    usuario_id,
    entrevista_id,
    cargo,
    nivel,
    nota,
    pontos_fortes,
    pontos_melhoria,
    avaliacao_completa,
  } = req.body;

  console.log("📥 Dados recebidos no feedback:", req.body); // DEBUG

  if (!usuario_id || !entrevista_id || !cargo || !nivel || !nota) {
    return res.status(400).json({
      erro: "Campos obrigatórios: usuario_id, entrevista_id, cargo, nivel, nota.",
    });
  }

  try {
    const novoFeedback = new Feedback({
      usuario_id,
      entrevista_id,
      cargo,
      nivel,
      nota,
      pontos_fortes: pontos_fortes || "",
      pontos_melhoria: pontos_melhoria || "",
      avaliacao_completa: avaliacao_completa || "",
    });

    const feedbackSalvo = await novoFeedback.save();

    console.log("✅ Feedback salvo:", feedbackSalvo._id); // DEBUG

    res.status(201).json({
      mensagem: "Feedback salvo com sucesso!",
      feedback_id: feedbackSalvo._id,
    });
  } catch (err) {
    console.error("❌ Erro ao salvar feedback:", err.message);
    res.status(500).json({ erro: "Erro interno ao salvar feedback." });
  }
});

// Buscar feedbacks de uma entrevista específica
app.get("/api/interviews/:id/feedback", async (req, res) => {
  const entrevista_id = req.params.id;

  try {
    const feedback = await Feedback.findOne({ entrevista_id });

    if (!feedback) {
      return res
        .status(404)
        .json({ erro: "Feedback não encontrado para esta entrevista." });
    }

    res.json({ feedback });
  } catch (err) {
    console.error("Erro ao buscar feedback:", err.message);
    res.status(500).json({ erro: "Erro interno ao buscar feedback." });
  }
});

// Buscar todos os feedbacks de um usuário
app.get("/api/users/:id/feedbacks", async (req, res) => {
  const usuario_id = req.params.id;

  try {
    const feedbacks = await Feedback.find({ usuario_id }).sort({
      data_criacao: -1,
    });

    res.json({ feedbacks });
  } catch (err) {
    console.error("Erro ao buscar feedbacks:", err.message);
    res.status(500).json({ erro: "Erro interno ao buscar feedbacks." });
  }
});

// ========== ATUALIZAR ROTA DE FINALIZAR ENTREVISTA ==========

// Finalizar entrevista (APENAS status e dados básicos)
app.put("/api/interviews/:id/finish", async (req, res) => {
  const entrevista_id = req.params.id;

  try {
    const resultado = await Entrevista.findByIdAndUpdate(
      entrevista_id,
      {
        data_fim: new Date(),
        status: "finalizada",
      },
      { new: true }
    );

    if (!resultado) {
      return res.status(404).json({ erro: "Entrevista não encontrada." });
    }

    await atualizarDesempenhoUsuario(resultado.usuario_id);

    res.json({
      mensagem: "Entrevista finalizada com sucesso!",
      entrevista: {
        id: resultado._id,
        cargo_entrevista: resultado.cargo_entrevista,
        nivel_entrevista: resultado.nivel_entrevista,
        status: resultado.status,
      },
    });
  } catch (err) {
    console.error("Erro ao finalizar entrevista:", err.message);
    res.status(500).json({ erro: "Erro interno ao finalizar entrevista." });
  }
});

// ========== CURRÍCULOS (OPCIONAL) ==========

// Upload de currículo
app.post("/api/users/:id/curriculum", async (req, res) => {
  const usuario_id = req.params.id;
  const {
    conteudo_texto,
    arquivo_path,
    habilidades_extraidas,
    experiencia_anos,
  } = req.body;

  if (!conteudo_texto) {
    return res.status(400).json({ erro: "Campo obrigatório: conteudo_texto." });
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
      mensagem: "Currículo salvo com sucesso!",
      curriculo_id: curriculoSalvo._id,
    });
  } catch (err) {
    console.error("Erro ao salvar currículo:", err.message);
    res.status(500).json({ erro: "Erro interno ao salvar currículo." });
  }
});

// ========== LOGIN ==========

// Rota de login
app.post("/api/users/login", async (req, res) => {
  const { email, senha } = req.body;

  if (!email || !senha) {
    return res.status(400).json({ erro: "Campos obrigatórios: email, senha." });
  }

  try {
    // Buscar usuário por email
    const usuario = await Usuario.findOne({ email });

    if (!usuario) {
      return res.status(404).json({ erro: "Usuário não encontrado." });
    }

    // Verificar senha (em um sistema real, usar bcrypt)
    if (usuario.senha !== senha) {
      return res.status(401).json({ erro: "Senha incorreta." });
    }

    res.json({
      mensagem: "Login realizado com sucesso!",
      usuario: {
        id: usuario._id,
        nome: usuario.nome,
        email: usuario.email,
        cargo_inferido: usuario.cargo_inferido,
        nivel_inferido: usuario.nivel_inferido,
      },
    });
  } catch (err) {
    console.error("Erro ao fazer login:", err.message);
    res.status(500).json({ erro: "Erro interno ao fazer login." });
  }
});

// Rota para listar todos os usuários (apenas para desenvolvimento)
app.get("/api/users", async (req, res) => {
  try {
    const usuarios = await Usuario.find().select("-senha");
    res.json({ usuarios });
  } catch (err) {
    console.error("Erro ao buscar usuários:", err.message);
    res.status(500).json({ erro: "Erro interno ao buscar usuários." });
  }
});

// Iniciar a conexão com o banco de dados e depois o servidor Express
connectDb().then(() => {
  app.listen(PORT, () => {
    console.log(`\n${"=".repeat(50)}`);
    console.log(
      ` API de IA de Entrevistas rodando em http://localhost:${PORT}`
    );
    console.log(` Sistema: Nova Estrutura de Dados`);
    console.log(`${"=".repeat(50)}\n`);
  });
});

// Fechar conexão com o banco ao encerrar o servidor
process.on("SIGINT", async () => {
  try {
    await mongoose.connection.close();
    console.log("\n✓ Conexão com banco de dados MongoDB fechada.");
    process.exit(0);
  } catch (err) {
    console.error("Erro ao fechar conexão com MongoDB:", err.message);
    process.exit(1);
  }
});
