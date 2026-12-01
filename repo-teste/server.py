"""Loja Mini 2: login, catálogo, pedidos e histórico. Só biblioteca padrão.

Uso: python3 server.py --port 8000
"""
import argparse
import json
import os
import secrets
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

USERS = {"ana": "ana123", "bruno": "bruno123"}
SESSIONS = {}

PRODUCTS = [
    {"id": 1, "name": "Caneca", "price_cents": 2990},
    {"id": 2, "name": "Agenda", "price_cents": 4550},
    {"id": 3, "name": "Bloco de notas", "price_cents": 1205},
    {"id": 4, "name": "Adesivos", "price_cents": 990},
]

ORDERS = []

CATALOG_DELAY_S = 0.8  # o catálogo vem de um serviço lento
PAYMENT_DELAY_S = 0.3  # a operadora do cartão demora para responder
PAYMENT_LIMIT_CENTS = 15000  # limite do cartão de teste


class PaymentError(Exception):
    pass


def authorize_payment(user, total_cents):
    """Simula a operadora: demora e recusa compras acima do limite."""
    time.sleep(PAYMENT_DELAY_S)
    if total_cents > PAYMENT_LIMIT_CENTS:
        raise PaymentError("pagamento recusado")


def find_product(pid):
    for p in PRODUCTS:
        if p["id"] == pid:
            return p
    return None


def compute_total(items):
    total = 0
    for item in items:
        product = find_product(item["id"])
        if product is None:
            raise ValueError(f"produto {item['id']} não existe")
        qty = int(item.get("qty", 1))
        if qty < 1:
            raise ValueError("quantidade inválida")
        total += product["price_cents"] * qty
    return total


def create_order(payload, user):
    items = payload.get("items", [])
    total = compute_total(items)
    authorize_payment(user, total)
    lines = [
        {"id": i["id"], "name": find_product(i["id"])["name"], "qty": int(i.get("qty", 1))}
        for i in items
    ]
    order = {"id": len(ORDERS) + 1, "user": user, "items": lines, "total_cents": total}
    ORDERS.append(order)
    return order


def list_orders(user):
    return ORDERS


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC_DIR, **kwargs)

    def log_message(self, *args):
        pass

    def _json(self, status, body, headers=None):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def _user(self):
        for part in self.headers.get("Cookie", "").split(";"):
            name, _, value = part.strip().partition("=")
            if name == "sessao" and value in SESSIONS:
                return SESSIONS[value]
        return None

    def _body(self):
        length = int(self.headers.get("Content-Length", 0))
        return json.loads(self.rfile.read(length) or b"{}")

    def do_GET(self):
        if self.path == "/api/health":
            return self._json(200, {"ok": True})
        if self.path.startswith("/api/"):
            user = self._user()
            if not user:
                return self._json(401, {"error": "não autenticado"})
            if self.path == "/api/me":
                return self._json(200, {"usuario": user})
            if self.path == "/api/products":
                time.sleep(CATALOG_DELAY_S)
                return self._json(200, PRODUCTS)
            if self.path == "/api/orders":
                return self._json(200, list_orders(user))
            return self._json(404, {"error": "não encontrado"})
        return super().do_GET()

    def do_POST(self):
        try:
            payload = self._body()
        except json.JSONDecodeError:
            return self._json(400, {"error": "json inválido"})
        if self.path == "/api/login":
            user = payload.get("usuario")
            if USERS.get(user) and USERS[user] == payload.get("senha"):
                token = secrets.token_hex(16)
                SESSIONS[token] = user
                return self._json(200, {"usuario": user},
                                  {"Set-Cookie": f"sessao={token}; Path=/; HttpOnly; SameSite=Lax"})
            return self._json(401, {"error": "usuário ou senha inválidos"})
        user = self._user()
        if not user:
            return self._json(401, {"error": "não autenticado"})
        if self.path == "/api/logout":
            for token in [t for t, u in SESSIONS.items() if u == user]:
                SESSIONS.pop(token, None)
            return self._json(200, {"ok": True}, {"Set-Cookie": "sessao=; Path=/; Max-Age=0"})
        if self.path == "/api/orders":
            try:
                order = create_order(payload, user)
            except PaymentError as exc:
                return self._json(402, {"error": str(exc)})
            except (ValueError, KeyError) as exc:
                return self._json(400, {"error": str(exc)})
            return self._json(201, order)
        return self._json(404, {"error": "não encontrado"})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    print("Carregando catálogo...", flush=True)
    time.sleep(1.5)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Loja Mini em http://127.0.0.1:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
