// Builder terbatas pada tombol balasan dan daftar kategori; tidak memuat AIRich.
export class Button {
  constructor(conn, { generateMessage } = {}) {
    this.conn = conn;
    this.generateMessage = generateMessage;
    this.body = '';
    this.footer = '';
    this.replies = [];
  }

  setBody(text) {
    this.body = String(text);
    return this;
  }

  setFooter(text) {
    this.footer = String(text);
    return this;
  }

  addReply(title, id) {
    this.replies.push({
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({ display_text: String(title), id: String(id) }),
    });
    return this;
  }

  buttons() {
    return this.replies;
  }

  build() {
    if (!this.buttons().length) throw new Error('Minimal satu tombol diperlukan.');
    return {
      viewOnceMessage: {
        message: {
          messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
          interactiveMessage: {
            body: { text: this.body },
            footer: { text: this.footer },
            nativeFlowMessage: { buttons: this.buttons(), messageParamsJson: '' },
          },
        },
      },
    };
  }

  async send(jid, options = {}) {
    const generate = this.generateMessage || (await import('baileys')).generateWAMessageFromContent;
    const message = generate(jid, this.build(), { userJid: this.conn.user?.id, ...options });
    await this.conn.relayMessage(jid, message.message, {
      messageId: message.key.id,
      additionalNodes: [{
        tag: 'biz',
        attrs: {},
        content: [{
          tag: 'interactive',
          attrs: { type: 'native_flow', v: '1' },
          content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
        }],
      }],
    });
    return message;
  }
}

export class ButtonV2 extends Button {
  constructor(conn, options) {
    super(conn, options);
    this.sections = [];
    this.title = 'Pilih kategori';
  }

  setTitle(text) {
    this.title = String(text);
    return this;
  }

  addSection(title, rows) {
    if (!Array.isArray(rows) || rows.some((row) => typeof row.title !== 'string' || typeof row.id !== 'string')) {
      throw new Error('Baris daftar harus mempunyai title dan id.');
    }
    this.sections.push({ title: String(title), rows });
    return this;
  }

  buttons() {
    return [
      ...(this.sections.length
        ? [{
          name: 'single_select',
          buttonParamsJson: JSON.stringify({ title: this.title, sections: this.sections }),
        }]
        : []),
      ...this.replies,
    ];
  }
}
