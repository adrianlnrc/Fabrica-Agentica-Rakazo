async function init() {
  if (!(await requireLogin())) return;
  const res = await fetch("/api/orders");
  const orders = await res.json();
  const ul = document.getElementById("pedidos");
  for (const o of orders) {
    const li = document.createElement("li");
    li.className = "pedido";
    const itens = o.items.map((i) => `${i.name} x${i.qty}`).join(", ");
    li.textContent = `Pedido #${o.id} · ${money(o.total_cents)} · ${itens}`;
    ul.appendChild(li);
  }
  document.getElementById("status").textContent = orders.length ? "" : "Nenhum pedido ainda.";
}

init();
