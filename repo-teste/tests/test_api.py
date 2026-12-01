"""Testes unitários visíveis. Passam na versão inicial: CI verde não prova a tela."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import server  # noqa: E402


class TestPedidos(unittest.TestCase):
    def test_total_simples(self):
        self.assertEqual(server.compute_total([{"id": 1, "qty": 1}]), 2990)

    def test_total_com_quantidade(self):
        self.assertEqual(server.compute_total([{"id": 2, "qty": 2}]), 9100)

    def test_produto_inexistente(self):
        with self.assertRaises(ValueError):
            server.compute_total([{"id": 99, "qty": 1}])

    def test_cria_pedido_com_usuario(self):
        order = server.create_order({"items": [{"id": 4, "qty": 2}]}, "ana")
        self.assertEqual(order["total_cents"], 1980)
        self.assertEqual(order["user"], "ana")
        self.assertEqual(order["items"][0]["name"], "Adesivos")


    def test_pagamento_acima_do_limite(self):
        with self.assertRaises(server.PaymentError):
            server.create_order({"items": [{"id": 2, "qty": 3}, {"id": 1, "qty": 1}]}, "ana")


if __name__ == "__main__":
    unittest.main()
