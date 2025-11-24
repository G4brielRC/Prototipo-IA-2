import streamlit as st
from langchain_community.chat_models import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
import os
from dotenv import load_dotenv
import requests
import json
import re  


# ========== CONFIGURAÇÕES ==========
load_dotenv()
API_BASE_URL = "http://localhost:3000/api"
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")


if not OPENAI_API_KEY:
    st.error("Erro: OPENAI_API_KEY não encontrada")
    st.stop()


os.environ["OPENAI_API_KEY"] = OPENAI_API_KEY


llm = ChatOpenAI(
    model_name="gpt-4o-mini",  
    temperature=0.7,
    max_tokens=500
)


# ========== MEMORY SIMPLES ==========
class SimpleMemory:
    def __init__(self, return_messages=True):
        self.messages = []
        self.return_messages = return_messages
   
    def save_context(self, input_dict, output_dict):
        self.messages.append({"role": "user", "content": input_dict["input"]})
        self.messages.append({"role": "assistant", "content": output_dict["output"]})
   
    def clear(self):
        self.messages.clear()


# ========== TEMPLATE DO SISTEMA ==========
system_template_base = """
Você é um entrevistador de RH profissional especializado em entrevistas técnicas e comportamentais.
Conduza uma entrevista simulada de forma progressiva, adaptando-se ao cargo mencionado pelo candidato.

Estamos realizando testes entao faça apenas 1 pergunta relacionada ao cargo mencionado pelo candidato e ja finalize a entrevista.

uma pergunta de cada vez, espere a resposta do candidato antes de prosseguir.

Ao finalizar, gere um feedback sobre o desempenho do usuaario

"""


# ========== FUNÇÕES DA API ==========

# ========== NOVAS FUNÇÕES PARA FEEDBACK ==========

def save_interview_feedback(usuario_id, entrevista_id, cargo, nivel, nota, pontos_fortes, pontos_melhoria, avaliacao_completa):
    """Salva feedback completo da entrevista - VERSÃO CORRIGIDA"""
    payload = {
        "usuario_id": str(usuario_id),  # ✅ Garantir que é string
        "entrevista_id": str(entrevista_id),  # ✅ Garantir que é string
        "cargo": cargo,
        "nivel": nivel,
        "nota": nota,
        "pontos_fortes": pontos_fortes,
        "pontos_melhoria": pontos_melhoria,
        "avaliacao_completa": avaliacao_completa
    }
    
    print("📤 Enviando payload para feedback:", payload)  # DEBUG
    
    try:
        response = requests.post(f"{API_BASE_URL}/feedbacks/save", json=payload)
        
        print("📥 Resposta do servidor:", response.status_code, response.text)  # DEBUG
        
        if response.status_code == 201:
            return True
        else:
            error_msg = response.json().get('erro', 'Erro desconhecido')
            st.error(f"❌ Erro ao salvar feedback: {error_msg}")
            return False
            
    except requests.exceptions.RequestException as e:
        st.error(f"❌ Erro de conexão ao salvar feedback: {e}")
        return False

#=============== HISTÓRICO ================

def get_user_feedbacks(user_id):
    """Busca todos os feedbacks do usuário"""
    try:
        response = requests.get(f"{API_BASE_URL}/users/{user_id}/feedbacks")
        
        if response.status_code == 200:
            return response.json().get('feedbacks', [])
        else:
            print(f"❌ Erro ao buscar feedbacks: {response.text}")
            return []
            
    except requests.exceptions.RequestException as e:
        print(f"❌ Erro de conexão ao buscar feedbacks: {e}")
        return []

# ========== FUNÇÃO FINISH_INTERVIEW ATUALIZADA ==========
def finish_interview(interview_id):
    """Finaliza entrevista (apenas status)"""
    try:
        print(f"📤 Enviando FINISH para entrevista {interview_id}")
        response = requests.put(f"{API_BASE_URL}/interviews/{interview_id}/finish")
        
        print(f"📥 Resposta FINISH: {response.status_code} - {response.text}")
        
        if response.status_code == 200:
            return True
        else:
            error_details = response.json().get('erro', 'Erro desconhecido')
            print(f"❌ Erro no FINISH: {error_details}")
            return False
            
    except requests.exceptions.RequestException as e:
        print(f"❌ Erro de conexão no FINISH: {e}")
        return False
    
# ========== FUNÇÕES DE USUÁRIO E ENTREVISTA ==========
def register_user(nome, email, senha, cargo_inferido=None, nivel_inferido=None):
    payload = {
        "nome": nome,
        "email": email,
        "senha": senha,
        "cargo_inferido": cargo_inferido,
        "nivel_inferido": nivel_inferido
    }
    try:
        response = requests.post(f"{API_BASE_URL}/users/register", json=payload)
        response.raise_for_status()
        return response.json()
    except requests.exceptions.RequestException as e:
        st.error(f"Erro ao registrar usuário: {e}")
        return None

# ========== FUNÇÃO DE LOGIN ATUALIZADA ==========

def login_user(email, senha):
    """Faz login do usuário - VERSÃO CORRIGIDA"""
    payload = {
        "email": email,
        "senha": senha
    }
    try:
        # USA A ROTA DE LOGIN ESPECÍFICA que já existe no server.js
        response = requests.post(f"{API_BASE_URL}/users/login", json=payload)
        
        if response.status_code == 200:
            return response.json()
        elif response.status_code == 401:
            return {"error": "Email ou senha incorretos"}
        elif response.status_code == 404:
            return {"error": "Usuário não encontrado"}
        else:
            return {"error": f"Erro no servidor: {response.status_code}"}
            
    except requests.exceptions.RequestException as e:
        return {"error": f"Erro de conexão: {e}"}

def get_user_by_id(user_id):
    """Busca usuário por ID"""
    try:
        response = requests.get(f"{API_BASE_URL}/users/{user_id}")
        if response.status_code == 200:
            return response.json()
        return None
    except requests.exceptions.RequestException as e:
        st.error(f"Erro ao buscar usuário: {e}")
        return None


def start_interview(user_id):
    """Inicia entrevista sem cargo/nível pré-definido"""
    payload = {
        "usuario_id": user_id
    }
    try:
        response = requests.post(f"{API_BASE_URL}/interviews/start", json=payload)
        response.raise_for_status()
        return response.json()
    except requests.exceptions.RequestException as e:
        st.error(f"Erro ao iniciar entrevista: {e}")
        return None


def log_interaction(interview_id, interaction_type, content, sentiment=None, score=None):
    payload = {
        "tipo": interaction_type,
        "conteudo": content,
        "analise_sentimento": sentiment,
        "pontuacao_resposta": score
    }
    try:
        response = requests.post(f"{API_BASE_URL}/interviews/{interview_id}/interact", json=payload)
        response.raise_for_status()
        return response.json()
    except requests.exceptions.RequestException as e:
        st.error(f"Erro ao registrar interação: {e}")
        return None


def update_interview(interview_id, cargo_detectado, nivel_atribuido):
    """Atualiza cargo e nível da entrevista após detecção - VERSÃO CORRIGIDA"""
    payload = {
        "cargo_detectado": cargo_detectado,
        "nivel_atribuido": nivel_atribuido
    }
    try:
        response = requests.put(f"{API_BASE_URL}/interviews/{interview_id}/update", json=payload)
        if response.status_code == 200:
            print(f"✅ Cargo e nível atualizados: {cargo_detectado} - {nivel_atribuido}")
            return True
        else:
            print(f"❌ Erro ao atualizar cargo/nível: {response.text}")
            return False
    except requests.exceptions.RequestException as e:
        print(f"❌ Erro de conexão ao atualizar: {e}")
        return False

# ========== FUNÇÕES DE DETECÇÃO ==========
def detectar_cargo(historico_conversa):
    """Detecta o cargo baseado na conversa - QUALQUER cargo"""
    prompt_deteccao = f"""
    Analise esta conversa de entrevista e identifique QUAL cargo está sendo discutido.
    Retorne APENAS o nome do cargo mencionado pelo candidato.
    Pode ser QUALQUER cargo (ex: Engenheiro de Software, Designer, Professor, Vendedor, etc).
   
    Conversa: {historico_conversa}
   
    Cargo detectado:
    """
   
    try:
        resposta = llm.invoke(prompt_deteccao)
        cargo = resposta.content.strip()
        return cargo if cargo else "Cargo Não Identificado"
    except:
        return "Cargo Não Identificado"


def extrair_experiencia(historico):
    """Extrai menções de experiência do histórico"""
    experiencias = ["estágio", "estagio", "júnior", "junior", "pleno", "sênior", "senior", "anos", "experiência", "experiencia", "experiente"]
    for exp in experiencias:
        if exp in historico.lower():
            return exp
    return ""


def atribuir_nivel(nota_final, experiencia_mention=""):
    """Atribui nível baseado na nota e experiência mencionada"""
    experiencia_mention = experiencia_mention.lower()
   
    if "sênior" in experiencia_mention or "senior" in experiencia_mention or nota_final >= 9:
        return "Sênior"
    elif "pleno" in experiencia_mention or nota_final >= 7:
        return "Pleno"
    elif "júnior" in experiencia_mention or "junior" in experiencia_mention or nota_final >= 5:
        return "Júnior"
    elif "estágio" in experiencia_mention or "estagio" in experiencia_mention or nota_final < 5:
        return "Estagiário"
    else:
        # Fallback baseado apenas na nota
        if nota_final >= 8: return "Pleno"
        elif nota_final >= 6: return "Júnior"
        else: return "Estagiário"


# ========== NOVAS FUNÇÕES PARA EXTRAIR PALAVRAS-CHAVE ==========
def extrair_palavras_chave_avaliacao(texto_avaliacao):
    """Extrai palavras-chave da avaliação para pontos fortes e melhorias"""
    palavras_fortes = []
    palavras_melhoria = []
    
    # Lista de palavras-chave comuns em avaliações
    palavras_comuns = {
        'fortes': ['confiança', 'clareza', 'experiência', 'conhecimento', 'prático', 
                  'técnico', 'comunicação', 'liderança', 'criatividade', 'proativo',
                  'organização', 'empatia', 'resiliência', 'flexibilidade', 'motivação',
                  'aprendizado', 'visão', 'estratégia', 'colaboração', 'iniciativa'],
        'melhoria': ['comunicação', 'estruturação', 'profundidade', 'clareza',
                    'exemplos', 'objetividade', 'confiança', 'empatia', 'foco',
                    'detalhes', 'prática', 'experiência', 'conhecimento', 'tempo',
                    'pressão', 'ansiedade', 'nervosismo', 'organização']
    }
    
    texto_lower = texto_avaliacao.lower()
    
    # Busca palavras fortes no texto
    for palavra in palavras_comuns['fortes']:
        if palavra in texto_lower:
            palavras_fortes.append(palavra)
    
    # Busca palavras de melhoria no texto
    for palavra in palavras_comuns['melhoria']:
        if palavra in texto_lower:
            palavras_melhoria.append(palavra)
    
    # Remove duplicatas e limita a 3-4 palavras cada
    palavras_fortes = list(set(palavras_fortes))[:4]
    palavras_melhoria = list(set(palavras_melhoria))[:4]
    
    # Fallback se não encontrar palavras
    if not palavras_fortes:
        palavras_fortes = ["confiança", "clareza"]
    if not palavras_melhoria:
        palavras_melhoria = ["comunicação", "estruturação"]
    
    return palavras_fortes, palavras_melhoria

def extrair_apenas_nota(texto_avaliacao):
    """Extrai apenas a nota numérica do texto de avaliação"""
    # Procura por padrões como "Nota: 7.5" ou "7.5/10"
    match_nota = re.search(r'Nota:\s*([0-9.]+)', texto_avaliacao)
    if not match_nota:
        match_nota = re.search(r'([0-9.]+)/10', texto_avaliacao)
    if not match_nota:
        match_nota = re.search(r'\b(\d+(?:\.\d+)?)\s*-\s*', texto_avaliacao)
    
    if match_nota:
        return float(match_nota.group(1))
    else:
        # Fallback: procura qualquer número entre 0-10 no texto
        numeros = re.findall(r'\b([0-9](?:\.[0-9])?)\b', texto_avaliacao)
        for num in numeros:
            nota = float(num)
            if 0 <= nota <= 10:
                return nota
        return 5.0  # Nota padrão se não encontrar


# ========== CONFIGURAÇÃO STREAMLIT ==========
st.set_page_config(page_title="IA de Entrevista com GPT", layout="centered")
st.title(" Simulador de Entrevistas com IA")


# ========== ESTADO DA SESSÃO ==========
if "user_id" not in st.session_state:
    st.session_state["user_id"] = None
if "user_name" not in st.session_state:
    st.session_state["user_name"] = None
if "user_email" not in st.session_state:
    st.session_state["user_email"] = None
if "interview_id" not in st.session_state:
    st.session_state["interview_id"] = None
if "mensagens" not in st.session_state:
    st.session_state["mensagens"] = []
if "memory" not in st.session_state:
    st.session_state["memory"] = SimpleMemory(return_messages=True)
if "conversation" not in st.session_state:
    st.session_state["conversation"] = None
if "show_login" not in st.session_state:
    st.session_state["show_login"] = None
if "entrevista_finalizada" not in st.session_state:
    st.session_state["entrevista_finalizada"] = False
if "dados_avaliacao" not in st.session_state:
    st.session_state["dados_avaliacao"] = None
if "mostrar_historico" not in st.session_state:
    st.session_state["mostrar_historico"] = False


# ========== INTERFACE ==========
if st.session_state["user_id"] is None:
    # Tela de Boas-Vindas
    st.subheader(" Bem-vindo ao Simulador de Entrevistas!")
    
    # Se show_login é None, mostra as opções
    if st.session_state.get("show_login") is None:
        col1, col2 = st.columns(2)
        
        with col1:
            if st.button(" Criar Nova Conta", use_container_width=True):
                st.session_state["show_login"] = False
                st.rerun()
        
        with col2:
            if st.button(" Entrar com Conta Existente", use_container_width=True):
                st.session_state["show_login"] = True
                st.rerun()
    
    # FORMULÁRIO DE LOGIN
    elif st.session_state["show_login"]:
        st.subheader(" Entrar na Minha Conta")
        
        # Botão Voltar FORA do formulário
        if st.button("← Voltar"):
            st.session_state["show_login"] = None
            st.rerun()
        
        with st.form(key="login_form"):
            login_email = st.text_input("Email:")
            login_senha = st.text_input("Senha:", type="password")
            submit_login = st.form_submit_button("Entrar")
            
            if submit_login:
                if login_email and login_senha:
                    user_data = login_user(login_email, login_senha)
                    
                    if user_data and "error" in user_data:
                        st.error(f"❌ {user_data['error']}")
                    elif user_data and user_data.get("usuario"):
                        st.session_state["user_id"] = user_data["usuario"]["id"]
                        st.session_state["user_name"] = user_data["usuario"]["nome"]
                        st.session_state["user_email"] = user_data["usuario"]["email"]
                        st.success(f"🎉 Bem-vindo de volta, {user_data['usuario']['nome']}!")
                        st.rerun()
                    else:
                        st.error("❌ Falha no login. Tente novamente.")
                else:
                    st.warning("⚠️ Por favor, preencha todos os campos.")
    
    # FORMULÁRIO DE REGISTRO
    else:
        st.subheader(" Criar Nova Conta")
        
        # Botão Voltar FORA do formulário
        if st.button("← Voltar"):
            st.session_state["show_login"] = None
            st.rerun()
        
        with st.form(key="register_form"):
            reg_nome = st.text_input("Nome Completo:")
            reg_email = st.text_input("Email:")
            reg_senha = st.text_input("Senha:", type="password")
            submit_register = st.form_submit_button("Registrar")
            
            if submit_register:
                if reg_nome and reg_email and reg_senha:
                    user_data = register_user(reg_nome, reg_email, reg_senha)
                    if user_data and user_data.get("usuario"):
                        st.session_state["user_id"] = user_data["usuario"]["id"]
                        st.session_state["user_name"] = user_data["usuario"]["nome"]
                        st.session_state["user_email"] = user_data["usuario"]["email"]
                        st.success(f"✅ Usuário {reg_nome} registrado com sucesso!")
                        st.rerun()
                    else:
                        st.error("❌ Falha ao registrar usuário.")
                else:
                    st.warning("⚠️ Por favor, preencha todos os campos.")

else:
    # ========== USUÁRIO JÁ LOGADO ==========
    # Remove completamente os formulários de registro/login
    st.sidebar.success(f" 🟢 Logado como: {st.session_state['user_name']}")
    st.sidebar.info(f" 📧 Email: {st.session_state['user_email']}")
    st.sidebar.info(f" 🆔 ID: {st.session_state['user_id']}")
    
    # Botão de Logout na sidebar
    if st.sidebar.button(" 🚪 Sair"):
        st.session_state["user_id"] = None
        st.session_state["user_name"] = None
        st.session_state["user_email"] = None
        st.session_state["interview_id"] = None
        st.session_state["mensagens"] = []
        st.session_state["memory"].clear()
        st.session_state["show_login"] = None
        st.session_state["entrevista_finalizada"] = False
        st.session_state["dados_avaliacao"] = None
        st.rerun()
    

        st.sidebar.markdown("---")
    st.sidebar.subheader("📊 Estatísticas")
    
    # Buscar dados atualizados do usuário
    user_data = get_user_by_id(st.session_state["user_id"])
    if user_data and user_data.get("usuario"):
        usuario = user_data["usuario"]
        st.sidebar.metric("📈 Entrevistas Realizadas", usuario.get("entrevistas_passadas", 0))
        st.sidebar.metric("⭐ Desempenho Médio", f"{usuario.get('desempenho_medio', 0):.1f}/10")

    #  ENTREVISTAS ANTERIORES
    if st.session_state.get("mostrar_historico"):
        st.subheader("📊 Entrevistas Anteriores")
        
        # Buscar feedbacks do usuário
        feedbacks = get_user_feedbacks(st.session_state["user_id"])
        
        if feedbacks:
            st.info(f"📈 Você tem {len(feedbacks)} entrevista(s) realizada(s)")
            
            # Mostrar cada feedback em um expander
            for i, feedback in enumerate(feedbacks):
                with st.expander(f"🎯 {feedback.get('cargo', 'Cargo não definido')} - {feedback.get('nivel', 'Nível não definido')} (Nota: {feedback.get('nota', 'N/A')}/10)", expanded=False):
                    col1, col2 = st.columns(2)
                    
                    with col1:
                        st.metric("📊 Nota", f"{feedback.get('nota', 'N/A')}/10")
                        st.write(f"**💼 Cargo:** {feedback.get('cargo', 'N/A')}")
                        st.write(f"**🎯 Nível:** {feedback.get('nivel', 'N/A')}")
                        st.write(f"**📅 Data:** {feedback.get('data_criacao', 'N/A')}")
                    
                    with col2:
                        st.success("✅ **Pontos Fortes**")
                        pontos_fortes = feedback.get('pontos_fortes', '')
                        if pontos_fortes:
                            for ponto in pontos_fortes.split(', '):
                                st.write(f"• {ponto}")
                        
                        st.warning("📈 **Áreas de Melhoria**")
                        pontos_melhoria = feedback.get('pontos_melhoria', '')
                        if pontos_melhoria:
                            for ponto in pontos_melhoria.split(', '):
                                st.write(f"• {ponto}")
                    
                    # Avaliação completa
                    with st.expander("📝 Ver Avaliação Completa"):
                        st.write(feedback.get('avaliacao_completa', 'Nenhuma avaliação disponível.'))
            
            # Botão para voltar
            if st.button("⬅️ Voltar para Início"):
                st.session_state["mostrar_historico"] = False
                st.rerun()
                
        else:
            st.warning("📭 Nenhuma entrevista anterior encontrada.")
            if st.button("⬅️ Voltar para Início"):
                st.session_state["mostrar_historico"] = False
                st.rerun()
        
        st.stop()  # Para a execução aqui se estiver mostrando histórico
    
    #  BOTÕES PRINCIPAIS DA PÁGINA INICIAL 
    col1, col2 = st.columns(2)
    
    with col1:
        if st.button("🎯 Iniciar Nova Entrevista", type="primary", use_container_width=True):
            if st.session_state["user_id"]:
                interview_data = start_interview(st.session_state["user_id"])
                if interview_data and interview_data.get("entrevista_id"):
                    st.session_state["interview_id"] = interview_data["entrevista_id"]
                    st.session_state["mensagens"] = []
                    st.session_state["memory"].clear()
                    st.session_state["entrevista_finalizada"] = False
                    st.session_state["dados_avaliacao"] = None
                    st.session_state["mensagens"].append({"role": "assistant", "content": "Olá! Bem-vindo(a) ao simulador de entrevistas. Para começar, me conte: qual posição ou área você está interessado em entrevistar?"})
                    st.success(f"🎊 Entrevista iniciada! ID: {st.session_state['interview_id']}")
                    st.rerun()
                else:
                    st.error("❌ Falha ao iniciar entrevista.")
    
    with col2:
        if st.button("📊 Ver Entrevistas Anteriores", type="secondary", use_container_width=True):
            st.session_state["mostrar_historico"] = True
            st.rerun()
    
       # VERIFICAR SE ENTREVISTA FOI FINALIZADA PARA MOSTRAR FEEDBACK
    if st.session_state.get("entrevista_finalizada") and st.session_state.get("dados_avaliacao"):
        dados = st.session_state["dados_avaliacao"]
        
        st.subheader("🎯 Feedback da Entrevista")
        st.info("Aqui está sua avaliação completa. Analise seus pontos fortes e áreas de desenvolvimento.")
        
        col1, col2 = st.columns(2)
        
        with col1:
            st.metric("📊 Nota Final", f"{dados['nota']}/10")
            st.metric("💼 Cargo", dados['cargo'])
            st.metric("🎯 Nível", dados['nivel'])
        
        with col2:
            st.success("✅ **Pontos Fortes**")
            for ponto in dados['pontos_fortes']:
                st.write(f"• {ponto}")
            
            st.warning("📈 **Áreas de Melhoria**")
            for ponto in dados['pontos_melhoria']:
                st.write(f"• {ponto}")
        
        # Avaliação completa (opcional)
        with st.expander("📝 Ver Avaliação Completa"):
            st.write(dados['avaliacao_completa'])
        
        col1, col2, col3 = st.columns([1, 2, 1])
        with col2:
            if st.button("🚪 Fechar Entrevista e Voltar", type="primary", use_container_width=True):
                # Limpa apenas os dados da entrevista, mantém o usuário logado
                st.session_state["interview_id"] = None
                st.session_state["mensagens"] = []
                st.session_state["memory"].clear()
                st.session_state["entrevista_finalizada"] = False
                st.session_state["dados_avaliacao"] = None
                st.session_state["conversation"] = None
                st.rerun()
        
        # Não mostra o resto da interface se a entrevista está finalizada
        st.stop()

    st.subheader("📋 Entrevista")

    # Exibição das Mensagens
    for msg in st.session_state["mensagens"]:
        if msg["role"] == "user":
            st.markdown(f"**👤 Você:** {msg['content']}")
        else:
            st.markdown(f"**🤖 Entrevistador:** {msg['content']}")

    # Input do Usuário
    if st.session_state["interview_id"] is not None:
        with st.form(key="chat_form", clear_on_submit=True):
            user_input = st.text_input("Digite sua resposta ou pergunta:", key="input_text")
            submit_button = st.form_submit_button("📤 Enviar")

            if submit_button and user_input:
                st.session_state["mensagens"].append({"role": "user", "content": user_input})
                log_interaction(st.session_state["interview_id"], "resposta_candidato", user_input)

                # Criar contexto dinâmico baseado na conversa
                formatted_system_prompt = system_template_base

                # Criar conversação
                if st.session_state["conversation"] is None:
                    prompt = ChatPromptTemplate.from_messages([
                        ("system", formatted_system_prompt),
                        MessagesPlaceholder(variable_name="chat_history"),
                        ("human", "{input}")
                    ])
                    st.session_state["conversation"] = prompt | llm
               
                # Executar conversa
                resposta = st.session_state["conversation"].invoke({
                    "chat_history": st.session_state["memory"].messages,
                    "input": user_input
                })
               
                # Salvar no memory
                st.session_state["memory"].save_context({"input": user_input}, {"output": resposta.content})
                resposta = resposta.content

                st.session_state["mensagens"].append({"role": "assistant", "content": resposta})
                log_interaction(st.session_state["interview_id"], "pergunta_ia", resposta)
                st.rerun()

        if st.button("🏁 Finalizar Entrevista e Avaliar", type="secondary"):
            if st.session_state["interview_id"]:
                with st.spinner("🔍 Analisando entrevista..."):
            # DETECTAR CARGO automaticamente (QUALQUER cargo)
                    historico = " ".join([msg["content"] for msg in st.session_state["mensagens"]])
                    cargo_detectado = detectar_cargo(historico)
                    experiencia_mention = extrair_experiencia(historico)
           
                # Avaliação final
                final_evaluation_system_message = f"Você é um avaliador de RH especializado em {cargo_detectado}. Com base no histórico da entrevista, forneça uma nota de 0 a 10, pontos fortes e pontos de melhoria para o candidato. Seja conciso."
            
                final_prompt = ChatPromptTemplate.from_messages([
                    ("system", final_evaluation_system_message),
                    MessagesPlaceholder(variable_name="chat_history"),
                    ("human", "{input}")
                ])
            
                final_chain = final_prompt | llm
                final_assessment = final_chain.invoke({
                    "chat_history": st.session_state["memory"].messages,
                    "input": "Por favor, avalie o desempenho geral do candidato nesta entrevista."
                })
                final_assessment = final_assessment.content

                # EXTRAIR APENAS A NOTA para o campo avaliacao_final
                nota = extrair_apenas_nota(final_assessment)
            
                # EXTRAIR PALAVRAS-CHAVE da avaliação
                palavras_fortes, palavras_melhoria = extrair_palavras_chave_avaliacao(final_assessment)

                nivel_atribuido = atribuir_nivel(nota, experiencia_mention)
            
                # Mostrar resultados NA TELA
                st.success(f" **Cargo Detectado:** {cargo_detectado}")
                st.success(f" **Nível Atribuído:** {nivel_atribuido}")
                st.success(f" **Nota Final:** {nota}/10")
                st.success(f" **Pontos Fortes:** {', '.join(palavras_fortes)}")
                st.success(f" **Áreas de Melhoria:** {', '.join(palavras_melhoria)}")
            
                           # ✅ ORDEM CORRETA COM DEBUG EXPLÍCITO:
            try:
                print("🎯 INICIANDO PROCESSO DE FINALIZAÇÃO")
                
                # 1. PRIMEIRO: Atualizar cargo e nível na entrevista
                print(f"1️⃣ CHAMANDO update_interview...")
                resultado_update = update_interview(st.session_state["interview_id"], cargo_detectado, nivel_atribuido)
                print(f"📋 RESULTADO update_interview: {resultado_update}")
                
                if resultado_update:
                    st.success("✅ Cargo e nível atualizados!")
                else:
                    st.error("❌ Falha ao atualizar cargo/nível")
                    print("💥 update_interview retornou False")
                
                # 2. SEGUNDO: Finalizar entrevista (mudar status para "finalizada")
                print(f"2️⃣ CHAMANDO finish_interview...")
                resultado_finish = finish_interview(st.session_state["interview_id"])
                print(f"📋 RESULTADO finish_interview: {resultado_finish}")
                
                if resultado_finish:
                    st.success("✅ Entrevista finalizada!")
                else:
                    st.error("❌ Falha ao finalizar entrevista")
                    print("💥 finish_interview retornou False")
                
                # 3. TERCEIRO: Salvar feedback na collection separada
                print(f"3️⃣ CHAMANDO save_interview_feedback...")
                resultado_feedback = save_interview_feedback(
                    st.session_state["user_id"],
                    st.session_state["interview_id"],
                    cargo_detectado,
                    nivel_atribuido,
                    str(nota),
                    ", ".join(palavras_fortes),
                    ", ".join(palavras_melhoria),
                    final_assessment
                )
                print(f"📋 RESULTADO save_interview_feedback: {resultado_feedback}")
                
                if resultado_feedback:
                    st.success("✅ Feedback salvo com sucesso!")
                else:
                    st.error("❌ Falha ao salvar feedback")
                
                # 4. Mostrar feedback na tela
                st.session_state["entrevista_finalizada"] = True
                st.session_state["dados_avaliacao"] = {
                    "cargo": cargo_detectado,
                    "nivel": nivel_atribuido,
                    "nota": nota,
                    "pontos_fortes": palavras_fortes,
                    "pontos_melhoria": palavras_melhoria,
                    "avaliacao_completa": final_assessment
                }
                
                print("🎊 PROCESSO DE FINALIZAÇÃO CONCLUÍDO")
                
            except Exception as e:
                print(f"💥 ERRO GERAL NO PROCESSO: {e}")
                st.error(f"❌ Erro no processo de finalização: {e}")
            else:
                st.warning("ℹ️ Nenhuma entrevista ativa para finalizar.")
        else:
            st.info("🎯 Clique em 'Iniciar Nova Entrevista' para começar!")

    if st.button("🔄 Reiniciar Tudo (Limpar Sessão)"):
        st.session_state["user_id"] = None
        st.session_state["user_name"] = None
        st.session_state["user_email"] = None
        st.session_state["interview_id"] = None
        st.session_state["mensagens"] = []
        st.session_state["memory"].clear()
        st.session_state["show_login"] = None
        st.session_state["entrevista_finalizada"] = False
        st.session_state["dados_avaliacao"] = None
        st.rerun()
