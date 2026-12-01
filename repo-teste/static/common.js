function money(cents) {
  return "R$ " + (cents / 100).toFixed(2).replace(".", ",");
}

async function requireLogin() {
  const res = await fetch("/api/me");
  if (res.status === 401) {
    location.href = "/login.html";
    return null;
  }
  const { usuario } = await res.json();
  document.getElementById("usuario-logado").textContent = usuario;
  document.getElementById("sair").addEventListener("click", async () => {
    await fetch("/api/logout", { method: "POST" });
    location.href = "/login.html";
  });
  return usuario;
}
