// Best-effort e-mail for grievance acknowledgements / decisions. If mail is not configured it just logs –
// the complaint is stored and the reference number is shown on screen either way.
const nodemailer = require("nodemailer");

const configured = () => Boolean(process.env.MAIL_HOST && process.env.MAIL_USER && process.env.MAIL_PASS);

async function sendMail(to, subject, html) {
  if (!configured()) {
    console.log("[mail] not configured – skipped:", subject);
    return false;
  }
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST,
      port: Number(process.env.MAIL_PORT || 587),
      secure: String(process.env.MAIL_SECURE || "false") === "true",
      auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
    });
    await transporter.sendMail({ from: `"MP Update" <${process.env.MAIL_USER}>`, to, subject, html });
    return true;
  } catch (e) {
    console.log("[mail] failed:", e.message);
    return false;
  }
}

const fmt = (d) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

exports.sendAcknowledgement = (g, siteUrl) =>
  sendMail(
    g.email,
    `शिकायत प्राप्त हुई – संदर्भ संख्या ${g.reference}`,
    `<p>नमस्कार ${esc(g.name)},</p>
     <p>आपकी शिकायत MP Update को मिल गई है।</p>
     <p><b>संदर्भ संख्या:</b> ${g.reference}<br><b>प्राप्ति:</b> ${fmt(g.createdAt)}<br><b>निर्णय की अंतिम तिथि:</b> ${fmt(g.decisionDueAt)}</p>
     <p>स्थिति देखने के लिए: <a href="${siteUrl}/track-complaint">${siteUrl}/track-complaint</a> (संदर्भ संख्या और यही ईमेल चाहिए)</p>
     <p>– MP Update</p>`
  );

exports.sendDecision = (g, siteUrl) =>
  sendMail(
    g.email,
    `शिकायत ${g.reference} – ${g.status === "resolved" ? "निस्तारित" : "निर्णय"}`,
    `<p>नमस्कार ${esc(g.name)},</p>
     <p>आपकी शिकायत (संदर्भ संख्या <b>${g.reference}</b>) पर निर्णय हो गया है।</p>
     <p><b>स्थिति:</b> ${g.status}<br><b>निर्णय:</b> ${esc(g.decision) || "—"}</p>
     <p>पूरी जानकारी: <a href="${siteUrl}/track-complaint">${siteUrl}/track-complaint</a></p>
     <p>– MP Update</p>`
  );
