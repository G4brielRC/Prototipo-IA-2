import requests
import json

BASE_URL = "http://localhost:3000/api"

def test_register_user():
    print("\n--- Testando Registro de Usuário ---")
    user_data = {
        "nome": "Teste Usuario",
        "email": "teste@example.com",
        "senha": "senha123"
    }
    try:
        response = requests.post(f"{BASE_URL}/users/register", json=user_data)
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.json()}")
        if response.status_code == 201:
            return response.json()["usuario"]["id"]
        elif response.status_code == 409: # Usuário já existe
            print("Usuário já registrado.")
            # Com MongoDB, o ID é um ObjectId. Para fins de teste,
            # vamos assumir que o registro falhou por email duplicado
            # e não tentaremos buscar o ID.
            return None
        else:
            return None
    except requests.exceptions.ConnectionError as e:
        print(f"Erro de conexão: {e}")
        return None

def test_start_interview(user_id):
    print("\n--- Testando Início de Entrevista ---")
    interview_data = {
        "usuario_id": user_id,
        "cargo_entrevista": "Desenvolvedor Python",
        "nivel_entrevista": "Júnior"
    }
    try:
        response = requests.post(f"{BASE_URL}/interviews/start", json=interview_data)
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.json()}")
        if response.status_code == 201:
            return response.json()["entrevista_id"]
        else:
            return None
    except requests.exceptions.ConnectionError as e:
        print(f"Erro de conexão: {e}")
        return None

def test_interact_interview(interview_id):
    print("\n--- Testando Interação na Entrevista ---")
    interaction_data = {
        "tipo": "pergunta_ia",
        "conteudo": "Fale sobre sua experiência com Python."
    }
    try:
        response = requests.post(f"{BASE_URL}/interviews/{interview_id}/interact", json=interaction_data)
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.json()}")
        if response.status_code == 201:
            return True
        else:
            return False
    except requests.exceptions.ConnectionError as e:
        print(f"Erro de conexão: {e}")
        return False

def test_finish_interview(interview_id):
    print("\n--- Testando Finalização de Entrevista ---")
    finish_data = {
        "nota_final": 8.5,
        "avaliacao_final": "Candidato promissor com bom conhecimento em Python.",
        "pontos_fortes": "Lógica de programação, conhecimento de frameworks.",
        "pontos_melhoria": "Conhecimento em bancos de dados NoSQL.",
        "duracao_minutos": 30
    }
    try:
        response = requests.put(f"{BASE_URL}/interviews/{interview_id}/finish", json=finish_data)
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.json()}")
        if response.status_code == 200:
            return True
        else:
            return False
    except requests.exceptions.ConnectionError as e:
        print(f"Erro de conexão: {e}")
        return False

def main():
    user_id = test_register_user()
    if user_id:
        print(f"Usuário registrado/encontrado com ID: {user_id}")
        interview_id = test_start_interview(user_id)
        if interview_id:
            print(f"Entrevista iniciada com ID: {interview_id}")
            if test_interact_interview(interview_id):
                print("Interação registrada com sucesso.")
                if test_finish_interview(interview_id):
                    print("Entrevista finalizada com sucesso.")
                else:
                    print("Falha ao finalizar entrevista.")
            else:
                print("Falha ao registrar interação.")
        else:
            print("Falha ao iniciar entrevista.")
    else:
        print("Falha ao registrar ou encontrar usuário.")

if __name__ == "__main__":
    main()

