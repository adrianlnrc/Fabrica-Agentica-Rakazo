document.getElementById("form-login").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      usuario: document.getElementById("usuario").value,
      senha: document.getElementById("senha").value,
    }),
  });
  if (res.ok) {
    location.href = "/";
  } else {
    const body = await res.json();
    document.getElementById("erro-login").textContent = body.error;
  }
});
