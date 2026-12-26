let transactions = [];
const $ = id => document.getElementById(id);
const API = "/api/transactions";

async function request(url, options) {
  const token = localStorage.getItem("token");
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401 && token) logout();
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function loadData() {
  try {
    const data = await request(API);
    transactions = data.map(t => ({ ...t, id: t._id }));
    render();
  } catch {
    alert("Could not load data. Please check that the server is running.");
  }
}
const money = n => (n < 0 ? "-" : "") + "₹" + Math.abs(n).toLocaleString("en-IN");

function el(tag, text, cls) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function showPage(page) {
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== page);
  document.querySelectorAll("nav button").forEach(b => {
    b.classList.toggle("active", b.dataset.page === page);
    if (b.dataset.page === page) $("title").textContent = b.querySelector("span").textContent;
  });
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => showPage(b.dataset.page));

function row(t, canDelete) {
  const li = el("li", "");
  const info = el("div", t.text);
  info.append(el("small", t.category || "Other"));
  li.append(info, el("span", money(t.amount), t.amount > 0 ? "plus" : "minus"));
  if (canDelete) {
    const del = el("button", "❌");
    del.setAttribute("aria-label", "Delete " + t.text);
    del.onclick = async () => {
      if (!confirm("Delete " + t.text + "?")) return;
      try {
        await request(API + "/" + t.id, { method: "DELETE" });
        await loadData();
      } catch {
        alert("Could not delete the transaction. Please try again.");
      }
    };
    li.append(del);
  }
  return li;
}

function renderList() {
  const q = $("search").value.toLowerCase();
  const found = transactions.filter(t => (t.text + " " + (t.category || "")).toLowerCase().includes(q));
  $("list").replaceChildren(...found.slice().reverse().map(t => row(t, true)));
}

function render() {
  let income = 0, expense = 0;
  const totals = {};
  transactions.forEach(t => {
    if (t.amount > 0) income += t.amount;
    else {
      expense -= t.amount;
      const c = t.category || "Other";
      totals[c] = (totals[c] || 0) - t.amount;
    }
  });
  $("balance").textContent = money(income - expense);
  $("income").textContent = money(income);
  $("expense").textContent = money(expense);
  $("recent").replaceChildren(...transactions.slice(-3).reverse().map(t => row(t, false)));
  renderList();

  $("bars").replaceChildren(...Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([name, sum]) => {
    const box = el("p", name + ": " + money(sum), "bar");
    const bar = el("div", "");
    bar.style.width = (sum / expense * 100) + "%";
    box.append(bar);
    return box;
  }));
  if (!expense) $("bars").textContent = "No expenses yet. Add one to see the chart.";
}

$("search").oninput = renderList;
$("form").onsubmit = async e => {
  e.preventDefault();
  const text = $("text").value.trim();
  const amount = Number($("amount").value);
  if (!text || !(amount > 0)) return alert("Enter a description and amount");
  const sign = Number(new FormData(e.target).get("type"));
  try {
    await request(API, {
      method: "POST",
      body: JSON.stringify({ text, amount: sign * amount, category: $("category").value })
    });
    e.target.reset();
    showPage("home");
    await loadData();
  } catch {
    alert("Could not save the transaction. Please check that the server is running.");
  }
};
function logout() {
  localStorage.removeItem("token");
  transactions = [];
  $("form").reset();
  $("search").value = "";
  render();
  showPage("home");
  $("auth").hidden = false;
}

async function signIn(path) {
  if (!$("authForm").reportValidity()) return;
  try {
    const { token } = await request("/api/" + path, {
      method: "POST",
      body: JSON.stringify({ email: $("email").value, password: $("password").value })
    });
    localStorage.setItem("token", token);
    $("authForm").reset();
    $("auth").hidden = true;
    await loadData();
  } catch (err) {
    alert(err.message);
  }
}

$("authForm").onsubmit = e => { e.preventDefault(); signIn("login"); };
$("signup").onclick = () => signIn("signup");
$("logout").onclick = logout;

if (localStorage.getItem("token")) {
  $("auth").hidden = true;
  loadData();
}