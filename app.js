console.log("JS Loaded");
// دادهٔ نمونه محصولات — می‌تونی از اینجا ویرایش کنی یا بعدا از CSV بارگذاری کنی
const sampleProducts = [
    { id: "p1", name: "کاور شفاف آیفون ۱۳", price: 120000, stock: 25, tag: "کاور", image: "" },
    { id: "p2", name: "گلس فول آیفون ۱۳", price: 70000, stock: 40, tag: "گلس", image: "" },
    { id: "p3", name: "شارژر دیواری ۲ آمپر", price: 45000, stock: 60, tag: "لوازم جانبی", image: "" },
    { id: "p4", name: "هندزفری سیمی", price: 35000, stock: 30, tag: "لوازم جانبی", image: "" },
    { id: "p5", name: "قاب سیلیکونی سامسونگ", price: 110000, stock: 15, tag: "کاور", image: "" },
    { id: "p6", name: "پاوربانک 10000mAh", price: 220000, stock: 12, tag: "لوازم جانبی", image: "" }
];

// کلید localStorage
const LS_PRODUCTS = "pos_products_v1";
const LS_SALES = "pos_sales_v1";

let PRODUCTS = loadProducts();
let SALES = loadSales();
let lastSaleRecord = null;
let undoTimeout = null;

// --- init ---
document.addEventListener("DOMContentLoaded", () => {
    renderTags();
    renderProductsGrid();
    renderSalesSummary();

    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
    document.getElementById("clearBtn").addEventListener("click", clearAllSales);
    document.getElementById("undoBtn").addEventListener("click", undoLastSale);
});

// --- load / save ---
function loadProducts() {
    const raw = localStorage.getItem(LS_PRODUCTS);
    if (raw) try { return JSON.parse(raw); } catch (e) { }
    localStorage.setItem(LS_PRODUCTS, JSON.stringify(sampleProducts));
    return sampleProducts;
}
function saveProducts() { localStorage.setItem(LS_PRODUCTS, JSON.stringify(PRODUCTS)); }

function loadSales() {
    const raw = localStorage.getItem(LS_SALES);
    if (raw) try { return JSON.parse(raw); } catch (e) { }
    return [];
}
function saveSales() { localStorage.setItem(LS_SALES, JSON.stringify(SALES)); }

// --- render tags (quick filter) ---
function getTags() {
    const s = {};
    PRODUCTS.forEach(p => s[p.tag] = (s[p.tag] || 0) + 1);
    return Object.keys(s);
}
function renderTags() {
    const container = document.getElementById("tags");
    container.innerHTML = "";
    const allBtn = createTagBtn("همه");
    allBtn.addEventListener("click", () => renderProductsGrid());
    container.appendChild(allBtn);
    getTags().forEach(tag => {
        const btn = createTagBtn(`${tag}`);
        btn.addEventListener("click", () => renderProductsGrid(tag));
        container.appendChild(btn);
    });
}
function createTagBtn(text) {
    const b = document.createElement("button");
    b.className = "tag-btn";
    b.textContent = text;
    return b;
}

// --- render products grid ---
function renderProductsGrid(filterTag = null) {
    const grid = document.getElementById("productsGrid");
    grid.innerHTML = "";
    const list = filterTag ? PRODUCTS.filter(p => p.tag === filterTag) : PRODUCTS;
    list.forEach(p => {
        const el = document.createElement("div");
        el.className = "card";
        el.innerHTML = `
  <img src="${p.image || `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><rect width='100%' height='100%' fill='%23eef2ff'/></svg>`}" alt="${p.name}" />
  <div class="name">${p.name}</div>
  <div class="price">${formatNum(p.price)} تومان</div>
  <div class="stock">موجودی: ${p.stock}</div>
`;
        // single click => add 1
        el.addEventListener("click", () => registerSale(p.id, 1));
        // double click => ask qty
        el.addEventListener("dblclick", async (ev) => {
            ev.preventDefault();
            const qty = parseInt(prompt("تعداد را وارد کنید:", "1"));
            if (!isNaN(qty) && qty > 0) registerSale(p.id, qty);
        });
        grid.appendChild(el);
    });
}

// --- register sale ---
function registerSale(productId, qty) {
    const product = PRODUCTS.find(p => p.id === productId);
    if (!product) return alert("محصول پیدا نشد.");
    if (product.stock < qty) {
        if (!confirm("موجودی کافی نیست. با این حال ثبت شود؟")) return;
    }
    const now = new Date().toISOString();
    const sale = {
        id: "s_" + Date.now(),
        product_id: productId,
        name: product.name,
        qty,
        price: product.price,
        total: product.price * qty,
        created_at: now
    };
    SALES.push(sale);
    // کاهش موجودی محلی
    product.stock = Math.max(0, product.stock - qty);
    saveSales();
    saveProducts();
    renderProductsGrid();
    renderSalesSummary();

    // undo handling
    lastSaleRecord = sale;
    showSnackbar();

    // auto clear undo after 3.5s
    clearTimeout(undoTimeout);
    undoTimeout = setTimeout(() => {
        lastSaleRecord = null;
        hideSnackbar();
    }, 3500);
}

// --- undo last sale ---
function undoLastSale() {
    if (!lastSaleRecord) return;
    // remove sale
    const idx = SALES.findIndex(s => s.id === lastSaleRecord.id);
    if (idx >= 0) {
        SALES.splice(idx, 1);
        // بازگردانی موجودی
        const prod = PRODUCTS.find(p => p.id === lastSaleRecord.product_id);
        if (prod) prod.stock += lastSaleRecord.qty;
        saveSales();
        saveProducts();
        renderProductsGrid();
        renderSalesSummary();
    }
    lastSaleRecord = null;
    clearTimeout(undoTimeout);
    hideSnackbar();
}

// --- render sales summary ---
function renderSalesSummary() {
    const el = document.getElementById("salesSummary");
    el.innerHTML = "";
    // تجمیع فروش بر اساس محصول
    const map = {};
    let totalAmount = 0, totalItems = 0;
    SALES.forEach(s => {
        if (!map[s.product_id]) map[s.product_id] = { ...s, qty: 0, total: 0 };
        map[s.product_id].qty += s.qty;
        map[s.product_id].total += s.total;
        totalAmount += s.total;
        totalItems += s.qty;
    });
    const rows = Object.values(map);
    if (rows.length === 0) {
        el.innerHTML = "<div style='color:var(--muted)'>هنوز فروشی ثبت نشده.</div>"
    } else {
        rows.forEach(r => {
            const row = document.createElement("div");
            row.className = "sale-row";
            row.innerHTML = `<div class="meta">${r.name} <div style="font-size:12px;color:var(--muted)">${formatNum(r.total)} تومان</div></div><div class="qty">x ${r.qty}</div>`;
            el.appendChild(row);
        });
    }
    document.getElementById("totalAmount").textContent = formatNum(totalAmount);
    document.getElementById("totalItems").textContent = totalItems;
}

// --- export CSV ---
function exportCsv() {
    if (SALES.length === 0) { alert("فروشی برای خروجی وجود ندارد."); return; }
    const headers = ["id", "product_id", "name", "qty", "price", "total", "created_at"];
    const rows = SALES.map(s => headers.map(h => JSON.stringify(s[h] ?? "")).join(","));
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

// --- clear all sales (dangerous) ---
function clearAllSales() {
    if (!confirm("آیا مطمئنی همهٔ رکوردهای فروش حذف شوند؟")) return;
    SALES = [];
    saveSales();
    renderSalesSummary();
    alert("حذف شد.");
}

// --- snackbar ---
function showSnackbar() {
    const s = document.getElementById("snackbar");
    s.classList.remove("hidden");
}
function hideSnackbar() {
    const s = document.getElementById("snackbar");
    s.classList.add("hidden");
}

// --- helpers ---
function formatNum(n) {
    return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}