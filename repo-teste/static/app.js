let products = [];
let cart = loadCart(); // lista de ids, um por unidade adicionada

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem("carrinho") || "[]");
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem("carrinho", JSON.stringify(cart));
}

function priceLabel(cents) {
  return "R$ " + String(cents / 100).replace(".", ",");
}

function productById(id) {
  return products.find((p) => p.id === id);
}

function cartTotal() {
  return cart.reduce((sum, id) => sum + (productById(id)?.price_cents ?? 0), 0);
}

function renderProducts() {
  const ul = document.getElementById("produtos");
  ul.innerHTML = "";
  for (const p of products) {
    const li = document.createElement("li");
    li.dataset.id = p.id;
    li.innerHTML =
      `<span class="nome">${p.name}</span>` +
      `<span class="preco">${priceLabel(p.price_cents)}</span>` +
      `<button class="adicionar">Adicionar</button>`;
    li.querySelector("button").addEventListener("click", () => {
      cart.push(p.id);
      saveCart();
      renderCart();
    });
    ul.appendChild(li);
  }
}

function renderCart() {
  const ul = document.getElementById("carrinho");
  ul.innerHTML = "";
  cart.forEach((id, index) => {
    const li = document.createElement("li");
    li.className = "item";
    li.dataset.id = id;
    li.innerHTML =
      `<span class="nome">${productById(id)?.name ?? "?"}</span>` +
      `<button class="remover">Remover</button>`;
    li.querySelector("button").addEventListener("click", () => {
      cart.splice(index, 1);
      saveCart();
      renderCart();
    });
    ul.appendChild(li);
  });
  document.getElementById("total").textContent = money(cartTotal());
}

async function checkout() {
  const msg = document.getElementById("mensagem");
  const res = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: cart.map((id) => ({ id, qty: 1 })) }),
  });
  const body = await res.json();
  if (res.ok) {
    msg.textContent = `Pedido #${body.id} confirmado`;
    cart = [];
    saveCart();
    renderCart();
  } else {
    msg.textContent = body.error;
  }
}

async function init() {
  if (!(await requireLogin())) return;
  renderCart();
  document.getElementById("finalizar").addEventListener("click", checkout);
  const res = await fetch("/api/products");
  products = await res.json();
  document.getElementById("status").textContent = "";
  renderProducts();
}

init();
