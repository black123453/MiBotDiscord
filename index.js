
const {
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ]
});

const PREFIX = "-";
const warnings = new Map();
const giveaways = new Map();

client.once("ready", () => {
  console.log(`Biuter JR conectado como ${client.user.tag}`);
});

// COMPROBAR JERARQUÍA Y PERMISOS
function canModerate(message, target, permission) {
  const moderator = message.member;
  const botMember = message.guild.members.me;

  if (!moderator.permissions.has(permission)) return false;
  if (!botMember.permissions.has(permission)) return false;

  if (target.id === message.author.id) return false;
  if (target.id === client.user.id) return false;

  if (
    target.roles.highest.position >=
    moderator.roles.highest.position &&
    message.guild.ownerId !== message.author.id
  ) return false;

  if (
    target.roles.highest.position >=
    botMember.roles.highest.position
  ) return false;

  return true;
}

// MENSAJES PRIVADOS
async function sendDM(member, text) {
  try {
    await member.send(text);
  } catch {
    // El usuario puede tener los mensajes privados cerrados.
  }
}

// MENSAJES
function error(message, text) {
  return message.reply(`❌ ${text}`);
}

// COMANDOS
client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift()?.toLowerCase();

  const target = message.mentions.members.first();
  const reason = args.slice(1).join(" ") || "Sin razón especificada";

  // AYUDA
  if (command === "help") {
    const embed = new EmbedBuilder()
      .setColor("#5865F2")
      .setTitle("🤖 Biuter JR - Comandos")
      .addFields(
        { name: "Moderación", value: "`-warn @usuario razón`\n`-warnings @usuario`\n`-clearwarnings @usuario`\n`-timeout @usuario tiempo razón`\n`-untimeout @usuario`\n`-kick @usuario razón`\n`-ban @usuario razón`\n`-unban ID`" },
        { name: "Diversión", value: "`-8ball pregunta`\n`-dado`\n`-coinflip`" },
        { name: "Sorteos", value: "`-sorteo personalizado tiempo ganadores premio`" }
      );

    return message.reply({ embeds: [embed] });
  }

  // WARN
  if (command === "warn") {
    if (!target) return error(message, "Menciona a un usuario.");
    if (!canModerate(message, target, PermissionsBitField.Flags.ModerateMembers))
      return error(message, "No tienes permisos o el usuario tiene un rol igual o superior.");

    const list = warnings.get(target.id) || [];
    list.push({ reason, moderator: message.author.tag });
    warnings.set(target.id, list);

    await sendDM(target.user, `⚠️ Has recibido una advertencia en **${message.guild.name}**.\nRazón: ${reason}`);

    return message.reply(`⚠️ ${target.user.tag} recibió una advertencia.`);
  }

  // VER WARNINGS
  if (command === "warnings") {
    if (!target) return error(message, "Menciona a un usuario.");

    const list = warnings.get(target.id) || [];
    const embed = new EmbedBuilder()
      .setColor("#FEE75C")
      .setTitle(`Advertencias de ${target.user.tag}`)
      .setDescription(
        list.length
          ? list.map((w, i) => `**${i + 1}.** ${w.reason} — ${w.moderator}`).join("\n")
          : "Este usuario no tiene advertencias."
      );

    return message.reply({ embeds: [embed] });
  }

  // BORRAR WARNINGS
  if (command === "clearwarnings") {
    if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return error(message, "Necesitas ser administrador.");

    if (!target) return error(message, "Menciona a un usuario.");

    warnings.delete(target.id);
    return message.reply(`✅ Advertencias de ${target.user.tag} eliminadas.`);
  }

  // TIMEOUT
  if (command === "timeout") {
    if (!target) return error(message, "Menciona a un usuario.");

    if (!canModerate(message, target, PermissionsBitField.Flags.ModerateMembers))
      return error(message, "No puedes moderar a ese usuario.");

    const duration = args[1];
    const match = duration?.match(/^(\d+)(s|m|h|d)$/i);

    if (!match) return error(message, "Usa un tiempo como 10m, 2h o 1d.");

    const units = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
    const ms = Number(match[1]) * units[match[2].toLowerCase()];

    if (ms > 28 * 86400000) return error(message, "El máximo es 28 días.");

    try {
      await target.timeout(ms, reason);
      await sendDM(target.user, `🔇 Has recibido un timeout en ${message.guild.name}.\nRazón: ${reason}`);
      return message.reply(`🔇 ${target.user.tag} recibió timeout.`);
    } catch {
      return error(message, "No pude aplicar el timeout.");
    }
  }

  // QUITAR TIMEOUT
  if (command === "untimeout") {
    if (!target) return error(message, "Menciona a un usuario.");

    if (!canModerate(message, target, PermissionsBitField.Flags.ModerateMembers))
      return error(message, "No puedes moderar a ese usuario.");

    try {
      await target.timeout(null, "Timeout retirado");
      return message.reply(`✅ Timeout retirado a ${target.user.tag}.`);
    } catch {
      return error(message, "No pude retirar el timeout.");
    }
  }

  // KICK
  if (command === "kick") {
    if (!target) return error(message, "Menciona a un usuario.");

    if (!canModerate(message, target, PermissionsBitField.Flags.KickMembers))
      return error(message, "No puedes expulsar a ese usuario.");

    try {
      await sendDM(target.user, `👢 Has sido expulsado de ${message.guild.name}.\nRazón: ${reason}`);
      await target.kick(reason);
      return message.reply(`👢 ${target.user.tag} fue expulsado.`);
    } catch {
      return error(message, "No pude expulsar al usuario.");
    }
  }

  // BAN
  if (command === "ban") {
    if (!target) return error(message, "Menciona a un usuario.");

    if (!canModerate(message, target, PermissionsBitField.Flags.BanMembers))
      return error(message, "No puedes banear a ese usuario.");

    try {
      await sendDM(target.user, `🔨 Has sido baneado de ${message.guild.name}.\nRazón: ${reason}`);
      await target.ban({ reason });
      return message.reply(`🔨 ${target.user.tag} fue baneado.`);
    } catch {
      return error(message, "No pude banear al usuario.");
    }
  }

  // UNBAN
  if (command === "unban") {
    if (!message.member.permissions.has(PermissionsBitField.Flags.BanMembers))
      return error(message, "Necesitas permiso para banear miembros.");

    const id = args[0];
    if (!id) return error(message, "Escribe el ID del usuario.");

    try {
      await message.guild.members.unban(id);
      return message.reply("✅ Usuario desbaneado.");
    } catch {
      return error(message, "No pude desbanearlo. Revisa el ID.");
    }
  }

  // LIMPIAR MENSAJES
  if (command === "clear") {
    if (!message.member.permissions.has(PermissionsBitField.Flags.ManageMessages))
      return error(message, "No tienes permiso para administrar mensajes.");

    const amount = Number(args[0]);

    if (!Number.isInteger(amount) || amount < 1 || amount > 100)
      return error(message, "Usa una cantidad entre 1 y 100.");

    try {
      const deleted = await message.channel.bulkDelete(amount, true);
      return message.channel.send(`🧹 Se eliminaron ${deleted.size} mensajes.`);
    } catch {
      return error(message, "No pude borrar los mensajes.");
    }
  }

  // 8BALL
  if (command === "8ball") {
    const answers = [
      "Sí, definitivamente.",
      "No lo creo.",
      "Puede ser.",
      "Es muy probable.",
      "Pregunta más tarde."
    ];

    return message.reply(`🎱 ${answers[Math.floor(Math.random() * answers.length)]}`);
  }

  // DADO
  if (command === "dado") {
    return message.reply(`🎲 Resultado: ${Math.floor(Math.random() * 6) + 1}`);
  }

  // MONEDA
  if (command === "coinflip") {
    return message.reply(`🪙 ${Math.random() < 0.5 ? "Cara" : "Cruz"}`);
  }

  // SORTEO PERSONALIZADO
  if (command === "sorteo") {
    if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild))
      return error(message, "Necesitas administrar el servidor.");

    if (args[0]?.toLowerCase() !== "personalizado")
      return error(message, "Usa: -sorteo personalizado 10m 1 Premio");

    const durationMatch = args[1]?.match(/^(\d+)(m|h|d)$/i);
    const winnersCount = Number(args[2]);
    const prize = args.slice(3).join(" ");

    if (!durationMatch || !Number.isInteger(winnersCount) || winnersCount < 1 || winnersCount > 20 || !prize)
      return error(message, "Ejemplo: -sorteo personalizado 10m 1 Nitro");

    const units = { m: 60000, h: 3600000, d: 86400000 };
    const duration = Number(durationMatch[1]) * units[durationMatch[2].toLowerCase()];

    if (duration > 7 * 86400000)
      return error(message, "La duración máxima es de 7 días.");

    const endTime = Date.now() + duration;

    const embed = new EmbedBuilder()
      .setColor("#EB459E")
      .setTitle("🎉 ¡SORTEO ACTIVO!")
      .setDescription(
        `🎁 **Premio:** ${prize}\n\n` +
        `🏆 **Ganadores:** ${winnersCount}\n` +
        `⏰ **Finaliza:** <t:${Math.floor(endTime / 1000)}:R>\n\n` +
        "Reacciona con 🎉 para participar."
      )
      .setFooter({ text: "Biuter JR • Mucha suerte" });

    const announcement = await message.channel.send({
      content: "@everyone 🎉 ¡Hay un nuevo sorteo!",
      embeds: [embed],
      allowedMentions: { parse: ["everyone"] }
    });

    await announcement.react("🎉");

    giveaways.set(announcement.id, true);

    setTimeout(async () => {
      try {
        const msg = await message.channel.messages.fetch(announcement.id);
        const reaction = msg.reactions.cache.get("🎉");

        if (!reaction) {
          await message.channel.send("🎉 El sorteo terminó, pero no hubo participantes.");
          giveaways.delete(announcement.id);
          return;
        }

        const users = await reaction.users.fetch();
        const participants = users.filter(user => !user.bot).map(user => user);

        const winners = [];

        while (participants.length && winners.length < winnersCount) {
          const index = Math.floor(Math.random() * participants.length);
          winners.push(participants.splice(index, 1)[0]);
        }

        giveaways.delete(announcement.id);

        if (!winners.length) {
          return message.channel.send("🎉 El sorteo terminó sin participantes.");
        }

        await message.channel.send(
          `🏆 ¡Sorteo terminado!\n🎁 Premio: **${prize}**\n🎉 Ganador(es): ${winners.map(user => `<@${user.id}>`).join(", ")}`,
          { allowedMentions: { users: winners.map(user => user.id) } }
        );
      } catch (err) {
        console.error("Error al finalizar sorteo:", err);
      }
    }, duration);

    return;
  }
});

// ERRORES
client.on("error", console.error);
process.on("unhandledRejection", console.error);

// INICIAR BOT
if (!process.env.DISCORD_TOKEN) {
  console.error("Falta configurar DISCORD_TOKEN en FadeHost.");
} else {
  client.login(process.env.DISCORD_TOKEN);
}

    
