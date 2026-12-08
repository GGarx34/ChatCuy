"use client";

import { useState } from "react";
import { Bot, Check, Inbox, Message } from "@/components/icons";

export function WhatsAppShowcase() {
  const [tab, setTab] = useState<"chat" | "dashboard">("chat");

  return (
    <div className="ui-window">
      <div className="ui-window__bar">
        <div className="row" style={{ gap: "var(--space-sm)" }}>
          <div className="ui-window__dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span className="fig label">Kopi Cuy · WhatsApp Toko</span>
        </div>

        <div className="ui-window__tabs" role="tablist" aria-label="Tampilan produk">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "chat"}
            data-active={tab === "chat" || undefined}
            className="ui-window__tab"
            onClick={() => setTab("chat")}
          >
            <Message size={13} />
            Chat pelanggan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "dashboard"}
            data-active={tab === "dashboard" || undefined}
            className="ui-window__tab"
            onClick={() => setTab("dashboard")}
          >
            <Inbox size={13} />
            Antrean toko
          </button>
        </div>
      </div>

      {tab === "chat" ? (
        <div className="ui-window__split">
          <div className="ui-window__chat">
            <div className="spread" style={{ paddingBottom: "var(--space-sm)", borderBottom: "var(--rule-hair) solid var(--color-rule)" }}>
              <div className="row" style={{ gap: "var(--space-sm)" }}>
                <span className="avatar" data-size="sm">RN</span>
                <div className="stack" style={{ gap: 0 }}>
                  <strong style={{ fontSize: "var(--text-sm)" }}>Rina · Kemang</strong>
                  <span className="label" style={{ fontSize: 11 }}>Pelanggan WhatsApp</span>
                </div>
              </div>
              <span className="badge" data-tone="live">Asisten aktif</span>
            </div>

            <div className="stack" style={{ gap: "var(--space-sm)", paddingBlock: "var(--space-xs)" }}>
              <div className="bubble" data-direction="inbound">
                <div>pesan KOPI-500 2</div>
                <div className="bubble__meta">
                  <span className="fig">14.20</span>
                </div>
              </div>

              <div className="bubble" data-direction="outbound">
                <div>
                  Pesanan <strong>#CC-20261201-4821</strong> tercatat:
                  <br />2× Kopi Susu Senja 500ml — <strong className="fig">Rp 64.000</strong>
                  <br />
                  <br />Scan QRIS di atas lalu kirim foto bukti bayar ke chat ini.
                </div>
                <div className="bubble__meta">
                  <Bot size={11} />
                  <span className="fig">14.20</span>
                </div>
              </div>

              <div className="bubble" data-direction="inbound">
                <div>[Foto bukti transfer dikirim]</div>
                <div className="bubble__meta">
                  <span className="fig">14.22</span>
                </div>
              </div>
            </div>

            <div className="frag-row" style={{ color: "var(--color-muted)" }}>
              <span>Balas sebagai staf (otomatis jeda bot)...</span>
              <strong style={{ color: "var(--color-accent-deep)" }}>Kirim</strong>
            </div>
          </div>

          <div className="ui-window__side">
            <div className="stack" style={{ gap: "var(--space-md)" }}>
              <span className="eyebrow">Tercatat otomatis</span>

              <div className="stack" style={{ gap: "var(--space-xs)" }}>
                <div className="spread">
                  <strong className="fig" style={{ fontSize: "var(--text-md)" }}>#CC-20261201-4821</strong>
                  <span className="badge" data-tone="notice">Bukti masuk</span>
                </div>
                <span className="label">2× Kopi Susu Senja 500ml · Stok dikurangi 2</span>
              </div>

              <hr className="hairline" />

              <div className="stack" style={{ gap: "var(--space-sm)", fontSize: "var(--text-xs)", color: "var(--color-ink-2)" }}>
                <div className="row" style={{ gap: "var(--space-sm)", alignItems: "flex-start" }}>
                  <Check size={14} />
                  <span>Harga dan sisa stok diambil langsung dari katalog aktif.</span>
                </div>
                <div className="row" style={{ gap: "var(--space-sm)", alignItems: "flex-start" }}>
                  <Check size={14} />
                  <span>QRIS toko terkirim otomatis ke ruang chat pelanggan.</span>
                </div>
                <div className="row" style={{ gap: "var(--space-sm)", alignItems: "flex-start" }}>
                  <Check size={14} />
                  <span>Begitu admin klik Terima Bukti, pelanggan dapat kabar lunas di WhatsApp.</span>
                </div>
              </div>
            </div>

            <div className="label" style={{ fontSize: "var(--text-xs)" }}>
              Saat staf membalas manual, asisten AI berhenti di utas tersebut agar chat tidak bertabrakan.
            </div>
          </div>
        </div>
      ) : (
        <div className="stack" style={{ gap: "var(--space-lg)", padding: "var(--space-xl)" }}>
          <div className="card-grid">
            <div className="rail" style={{ padding: "var(--space-md)" }}>
              <span className="label">Chat hari ini</span>
              <div className="fig" style={{ fontSize: "var(--text-title)", fontWeight: 700, marginTop: 2 }}>128</div>
              <span className="label">118 dijawab otomatis</span>
            </div>
            <div className="rail" style={{ padding: "var(--space-md)" }}>
              <span className="label">Pesanan masuk</span>
              <div className="fig" style={{ fontSize: "var(--text-title)", fontWeight: 700, marginTop: 2 }}>34</div>
              <span className="label fig">Rp 2.450.000</span>
            </div>
            <div className="rail" style={{ padding: "var(--space-md)" }}>
              <span className="label">Menunggu cek mutasi</span>
              <div className="fig" style={{ fontSize: "var(--text-title)", fontWeight: 700, marginTop: 2 }}>3</div>
              <span className="label">Bukti foto di pesan</span>
            </div>
          </div>

          <div className="table-wrap" style={{ border: "var(--rule-hair) solid var(--color-rule)", borderRadius: "var(--radius-input)" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Nomor</th>
                  <th>Pelanggan</th>
                  <th className="table__num">Total</th>
                  <th>Status bayar</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="fig">#CC-20261201-4821</td>
                  <td>Rina · Kemang</td>
                  <td className="table__num fig">Rp 64.000</td>
                  <td><span className="badge" data-tone="notice">Dilaporkan</span></td>
                </tr>
                <tr>
                  <td className="fig">#CC-20261201-4819</td>
                  <td>Budi · Tebet</td>
                  <td className="table__num fig">Rp 96.000</td>
                  <td><span className="badge" data-tone="live">Lunas</span></td>
                </tr>
                <tr>
                  <td className="fig">#CC-20261201-4814</td>
                  <td>Sari · Bintaro</td>
                  <td className="table__num fig">Rp 45.000</td>
                  <td><span className="badge" data-tone="live">Dikirim</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
