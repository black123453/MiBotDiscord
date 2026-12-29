
const {
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  Partials
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.Reaction
  ]
});

const PREFIX = "-";
const warnings = new Map();

client.once("ready", () => {
  console.log(`Biuter JR conectado como ${client.user.tag}`);
});

function parseTime(value) {
  const match = value.match(/^(\d+)(m|h|d)$/i);
  if (!match) return null;

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();

  const multiplier = {
    m: 60000,
    h: 3600000,
    d: 86400000
  }[unit];

  const time = amount * multiplier;
  return time > 0 && time <= 28 * 86400000 ? time : null;
}

async function notify(member, reason, action, moderator, duration = "") {
  try {
    await member.send(
      `⚠️ **Biuter JR | Sanción**\n\n` +
      `**Sanción:** ${action}\n` +
      `**Razón:** ${reason}\n` +
      `**Moderador:** ${moderator}\n` +
      (duration ? `**Duración:** ${duration}\n` : "")
    );
    return true;
  } catch {
    return false;
  }
}

client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(1).trim().split(/\s+/);
  const command = args.shift()?.toLowerCase();

  const member = message.member;
  const target = message.mentions.members.first();
  const reason = args.slice(1).join(" ") || "Sin razón especificada";

  if (command === "help") {
    return message.reply(
      "**🤖 BIUTER JR | COMANDOS**\n\n" +
      "**Moderación**\n" +
      "`-warn @usuario razón`\n" +
      "`-timeout @usuario 10m razón`\n" +
      "`-untimeout @usuario`\n" +
      "`-kick @usuario razón`\n" +
      "`-ban @usuario razón`\n" +
      "`-unban ID`\n" +
      "`-warnings @usuario`\n" +
      "`-clearwarnings @usuario`\n\n" +
      "**Diversión**\n" +
      "`-8ball pregunta`\n" +
      "`-dado`\n" +
      "`-coinflip`\n\n" +
      "**Sorteos**\n" +
      "`-sorteo 10m premio`"
    );
  }

  if (command === "dado") {
    return message.reply(
      `🎲 Salió un **${Math.floor(Math.random() * 6) + 1}**`
    );
  }

  if (command === "coinflip") {
    return message.reply(
      `🪙 ${Math.random() < 0.5 ? "Cara" : "Cruz"}`
    );
  }

  if (command === "8ball") {
    if (!args.length) return message.reply("Escribe una pregunta.");
    const answers = [
      "Sí, definitivamente.",
      "No lo creo.",
      "Puede ser.",
      "Pregúntame después.",
      "¡Claro que sí!"
    ];
    return message.reply(
      `🎱 ${answers[Math.floor(Math.random() * answers.length)]}`
    );
  }

  if (command === "sorteo") {
    const duration = parseTime(args[0] || "");
    const prize = args.slice(1).join(" ");

    if (!duration || !prize) {
      return message.reply("Uso: `-sorteo 10m premio`");
    }

    const end = Date.now() + duration;
    const giveaway = await message.channel.send(
      `🎉 **SORTEO DE BIUTER JR**\n\n` +
      `🎁 Premio: **${prize}**\n` +
      `👤 Organizador: ${message.author}\n` +
      `⏰ Finaliza: <t:${Math.floor(end / 1000)}:R>\n\n` +
      "Reacciona con 🎉 para participar."
    );

    await giveaway.react("🎉");

    setTimeout(async () => {
      try {
        const reaction = giveaway.reactions.cache.get("🎉");
        if (!reaction) return giveaway.reply("Sorteo sin participantes.");

        const users = await reaction.users.fetch();
        const participants = users.filter(user => !user.bot);

        if (!participants.size) {
          return giveaway.reply("No hubo participantes.");
        }

        const winner = participants.random();
        giveaway.reply(`🏆 ¡Felicidades ${winner}! Ganaste **${prize}**.`);
      } catch (error) {
        console.error(error);
      }
    }, duration);
    return;
  }

  const moderationCommands = [
    "warn", "timeout", "untimeout",
    "kick", "ban", "unban",
    "warnings", "clearwarnings"
  ];

  if (!moderationCommands.includes(command)) return;

  if (!member.permissions.has(PermissionsBitField.Flags.ModerateMembers) &&
      !member.permissions.has(PermissionsBitField.Flags.Administrator)) {
    return message.reply("❌ No tienes permiso para usar esto.");
  }

  if (command === "unban") {
    if (!member.permissions.has(PermissionsBitField.Flags.BanMembers) &&
        !member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return message.reply("❌ Necesitas permiso de ban.");
    }

    const id = args[0];
    if (!id) return message.reply("Uso: `-unban ID`");

    try {
      await message.guild.members.unban(id);
      return message.reply("✅ Usuario desbaneado.");
    } catch {
      return message.reply("❌ No se pudo desbanear. Revisa el ID.");
    }
  }

  if (!target && command !== "unban") {
    return message.reply("❌ Debes mencionar a un usuario.");
  }

 if (target && (
  target.id === message.author.id ||
  target.id === client.user.id ||
  (command !== "warn" &&
  target.roles.highest.position >= member.roles.highest.position)
)) {
  return message.reply("❌ No puedes sancionar a ese usuario.");
}

  if (command === "warn") {
    const list = warnings.get(target.id) || [];
    list.push(reason);
    warnings.set(target.id, list);

    const sent = await notify(
      target, reason, "Advertencia", message.author.tag
    );

    return message.reply(
      `⚠️ ${target} recibió una advertencia.\n` +
      `Razón: ${reason}\n` +
      (sent ? "📩 MD enviado." : "⚠️ No se pudo enviar el MD.")
    );
  }

  if (command === "warnings") {
    const list = warnings.get(target.id) || [];
    return message.reply(
      `📋 Advertencias de ${target.user.tag}: ${list.length}\n` +
      (list.map((w, i) => `${i + 1}. ${w}`).join("\n") || "Ninguna.")
    );
  }

  if (command === "clearwarnings") {
    warnings.delete(target.id);
    return message.reply(`✅ Advertencias de ${target} borradas.`);
  }

  if (command === "timeout") {
    const duration = parseTime(args[1] || "");
    if (!duration) {
      return message.reply("Uso: `-timeout @usuario 10m razón` (máximo 28d)");
    }

    const sent = await notify(
      target, reason, "Timeout", message.author.tag, args[1]
    );

    try {
      await target.timeout(duration, reason);
      return message.reply(
        `🔇 ${target} recibió timeout por ${args[1]}.\n` +
        (sent ? "📩 MD enviado." : "⚠️ No se pudo enviar el MD.")
      );
    } catch {
      return message.reply("❌ No pude aplicar el timeout.");
    }
  }

  if (command === "untimeout") {
    try {
      await target.timeout(null);
      return message.reply(`✅ Timeout retirado a ${target}.`);
    } catch {
      return message.reply("❌ No pude retirar el timeout.");
    }
  }

  if (command === "kick" || command === "ban") {
    const permission = command === "kick"
      ? PermissionsBitField.Flags.KickMembers
      : PermissionsBitField.Flags.BanMembers;

    if (!member.permissions.has(permission) &&
        !member.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return message.reply("❌ No tienes el permiso necesario.");
    }

    const action = command === "kick" ? "Expulsión" : "Baneo";
    const sent = await notify(
      target, reason, action, message.author.tag
    );

    try {
      if (command === "kick") {
        await target.kick(reason);
      } else {
        await target.ban({ reason });
      }

      return message.reply(
        `✅ ${target.user.tag}: ${action} aplicada.\n` +
        `Razón: ${reason}\n` +
        (sent ? "📩 MD enviado." : "⚠️ No se pudo enviar el MD.")
      );
    } catch {
      return message.reply("❌ No pude aplicar la sanción.");
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
