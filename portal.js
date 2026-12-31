(function () {
  const $ = (s) => document.querySelector(s);
  const OFFLINE = "Logins need the app server. In the backend folder run: uvicorn main:app, then open http://127.0.0.1:8000/login.html";

  async function api(path, method, data) {
    let res, out;
    try {
      res = await fetch("/api/" + path, {
        method: method || "GET",
        headers: data ? { "Content-Type": "application/json" } : {},
        body: data ? JSON.stringify(data) : undefined,
      });
      out = await res.json();
    } catch (e) {
      throw new Error(OFFLINE);
    }
    if (!res.ok) throw Object.assign(new Error(out.error || "Something went wrong."), { status: res.status });
    return out;
  }

  function onSubmit(form, work) {
    const msg = form.querySelector(".msg");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const button = form.querySelector("button");
      button.disabled = true;
      msg.textContent = "";
      try {
        msg.textContent = (await work(Object.fromEntries(new FormData(form)))) || "";
      } catch (err) {
        msg.textContent = err.message;
      }
      button.disabled = false;
    });
  }

  document.querySelectorAll("[data-login]").forEach((form) =>
    onSubmit(form, async (data) => {
      const user = await api("login", "POST", { ...data, role: form.dataset.login });
      location.href = user.role + ".html";
    }),
  );

  const area = $("[data-private]");
  if (!area) return;

  function showPassword(r) {
    const box = $("#temp");
    box.textContent = `Temporary password for ${r.username}: ${r.password} — give it to the student now. It is not shown again.`;
    box.hidden = false;
  }

  function button(label, action) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", () => action().catch((e) => alert(e.message)));
    return b;
  }

  async function loadStudents() {
    const rows = await api("students");
    $("#list").replaceChildren(
      ...rows.map((s) => {
        const tr = document.createElement("tr");
        [s.username, s.name].forEach((v) => (tr.insertCell().textContent = v));
        tr.insertCell().append(
          button("Reset password", async () => {
            if (confirm(`Reset the password for ${s.username}?`)) showPassword(await api("students/" + s.id, "POST", {}));
          }),
          button("Remove", async () => {
            if (!confirm(`Remove ${s.name} (${s.username})?`)) return;
            await api("students/" + s.id, "DELETE", {});
            await loadStudents();
          }),
        );
        return tr;
      }),
    );
  }

  $("#logout").addEventListener("click", async () => {
    await api("logout", "POST", {}).catch(() => {});
    location.href = "login.html";
  });

  onSubmit($("#password-form"), async (data) => {
    await api("password", "POST", data);
    $("#password-form").reset();
    const note = $("#must-change");
    if (note) note.hidden = true;
    return "Password changed.";
  });

  if ($("#add-form"))
    onSubmit($("#add-form"), async (data) => {
      showPassword(await api("students", "POST", data));
      $("#add-form").reset();
      await loadStudents();
    });

  (async () => {
    try {
      const user = await api("me");
      if (user.role !== area.dataset.private) return void (location.href = user.role + ".html");
      $("#who").textContent = `${user.name} (${user.username})`;
      area.hidden = false;
      if ($("#must-change")) $("#must-change").hidden = !user.must_change;
      if (user.role === "teacher") await loadStudents();
    } catch (e) {
      if (e.status === 401) location.href = "login.html";
      else $("#who").textContent = e.message;
    }
  })();
})();
