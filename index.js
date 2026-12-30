const {
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  EmbedBuilder
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

const PREFIX = '-';
const COLOR = 0x5865F2;
const SUCCESS = 0x57F287;
const WARNING = 0xFEE75C;
const DANGER = 0xED4245;
const DATA_FILE = path.join(__dirname, 'warnings.json');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ]
});

let warnings = {};

try {
  if (fs.existsSync(DATA_FILE)) {
    warnings = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  }
} catch (error) {
  console.error(error);
}

function saveWarnings() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(warnings, null, 2));
}

function makeEmbed(title, description, color = COLOR) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'Biuter JR • Sistema de administración' })
    .setTimestamp();
}

function replyEmbed(message, title, description, color = COLOR) {
  return message.reply({
    embeds: [makeEmbed(title, description, color)]
  });
}

function fail(message, description) {
  return replyEmbed(message, '⚠️ No se pudo completar', description, DANGER);
}

function success(message, title, description) {
  return replyEmbed(message, title, description, SUCCESS);
}

function parseDuration(value, allowSeconds = true) {
  const match = String(value || '').match(
    allowSeconds ? /^(\d+)(s|m|h|d)$/i : /^(\d+)(m|h|d)$/i
  );

  if (!match) return null;

  const units = {
    s: 1000,
    m: 60000,
    h: 3600000,
    d: 86400000
  };

  const amount = Number(match[1]);

  if (!Number.isSafeInteger(amount) || amount < 1) return null;

  return amount * units[match[2].toLowerCase()];
}

function getMember(message) {
  return message.mentions.members.first() || null;
}

function getReason(args, startAt) {
  return args.slice(startAt).join(' ').trim() || 'Sin razón especificada';
}

function permissionName(permission) {
  const names = {
    [PermissionsBitField.Flags.ModerateMembers]: 'Moderar miembros',
    [PermissionsBitField.Flags.KickMembers]: 'Expulsar miembros',
    [PermissionsBitField.Flags.BanMembers]: 'Banear miembros',
    [PermissionsBitField.Flags.ManageMessages]: 'Gestionar mensajes',
    [PermissionsBitField.Flags.ManageRoles]: 'Gestionar roles',
    [PermissionsBitField.Flags.ManageChannels]: 'Gestionar canales',
    [PermissionsBitField.Flags.ManageGuild]: 'Gestionar servidor'
  };

  return names[permission] || 'el permiso necesario';
}

function checkModeration(message, target, permission) {
  const guild = message.guild;
  const moderator = message.member;
  const botMember = guild.members.me;

  if (!target) return 'Menciona a un usuario válido.';
  if (target.id === message.author.id) return 'No puedes moderarte a ti mismo.';
  if (target.id === client.user.id) return 'No puedes moderar al bot.';
  if (target.id === guild.ownerId) return 'No puedes moderar al propietario.';

  if (!moderator.permissions.has(permission)) {
    return `Te falta el permiso **${permissionName(permission)}**.`;
  }

  if (!botMember || !botMember.permissions.has(permission)) {
    return `A Biuter JR le falta el permiso **${permissionName(permission)}**.`;
  }

  if (
    message.author.id !== guild.ownerId &&
    target.roles.highest.position >= moderator.roles.highest.position
  ) {
    return 'Tu rol debe estar por encima del usuario.';
  }

  if (target.roles.highest.position >= botMember.roles.highest.position) {
    return 'El rol de Biuter JR debe estar por encima del usuario.';
  }

  return null;
}

function checkWarn(message, target) {
  if (!target) return 'Menciona a un usuario válido.';

  if (
    target.id === message.author.id ||
    target.id === client.user.id
  ) {
    return 'No puedes advertirte a ti mismo ni al bot.';
  }

  if (!message.member.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
    return 'Necesitas **Gestionar mensajes**.';
  }

  if (
    message.author.id !== message.guild.ownerId &&
    target.roles.highest.position >= message.member.roles.highest.position
  ) {
    return 'Tu rol debe estar por encima del usuario.';
  }

  return null;
}

async function sendSanctionDM(user, guild, type, reason, extra = '') {
  const descriptions = {
    warn: 'Has recibido una advertencia.',
    timeout: 'Se te ha aplicado un timeout.',
    untimeout: 'Se ha retirado tu timeout.',
    kick: 'Has sido expulsado del servidor.',
    ban: 'Has sido baneado del servidor.'
  };

  const notification = makeEmbed(
    `📋 Aviso de moderación • ${guild.name}`,
    descriptions[type] || 'Notificación de moderación.',
    type === 'warn' ? WARNING : DANGER
  ).addFields(
    { name: 'Motivo', value: reason || 'Sin razón especificada' },
    ...(extra ? [{ name: 'Duración', value: extra }] : [])
  );

  try {
    await user.send({ embeds: [notification] });
    return true;
  } catch {
    return false;
  }
}

client.once('ready', () => {
  console.log(`✅ Biuter JR conectado como ${client.user.tag}`);
  client.user.setActivity('-help | Administración');
});

client.on('messageCreate', async message => {
  if (
    !message.guild ||
    message.author.bot ||
    !message.content.startsWith(PREFIX)
  ) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = (args.shift() || '').toLowerCase();

  if (!command) return;

  const target = getMember(message);
  const reasonFromSecond = getReason(args, 1);

  try {

    // AYUDA
    if (command === 'help' || command === 'ayuda') {
      const help = makeEmbed(
        '🤖 Biuter JR • Centro de comandos',
        'Todos los comandos utilizan el prefijo `-`.'
      ).addFields(
        {
          name: '🛡️ MODERACIÓN',
          value:
            '`-warn @usuario razón`\n' +
            '`-warnings @usuario`\n' +
            '`-clearwarnings @usuario`\n' +
            '`-timeout @usuario 10m razón`\n' +
            '`-untimeout @usuario razón`\n' +
            '`-kick @usuario razón`\n' +
            '`-ban @usuario razón`\n' +
            '`-unban ID razón`\n' +
            '`-clear 25`'
        },
        {
          name: '🔧 ADMINISTRACIÓN',
          value:
            '`-lock`\n' +
            '`-unlock`\n' +
            '`-slowmode 5`\n' +
            '`-roleadd @usuario @rol`\n' +
            '`-roleremove @usuario @rol`'
        },
        {
          name: '🔎 INFORMACIÓN',
          value:
            '`-userinfo @usuario`\n' +
            '`-serverinfo`\n' +
            '`-avatar @usuario`'
        },
        {
          name: '🎉 DIVERSIÓN',
          value:
            '`-poll pregunta | opción 1 | opción 2`\n' +
            '`-8ball pregunta`\n' +
            '`-dado`\n' +
            '`-coinflip`\n' +
            '`-sorteo personalizado 10m 1 Nitro`'
        }
      );

      return message.reply({ embeds: [help] });
    }

    // WARN
    if (command === 'warn') {
      const issue = checkWarn(message, target);
      if (issue) return fail(message, issue);

      const reason = reasonFromSecond;
      const key = `${message.guild.id}:${target.id}`;

      warnings[key] ||= [];

      warnings[key].push({
        reason,
        moderator: message.author.tag,
        date: new Date().toISOString()
      });

      saveWarnings();

      const dmSent = await sendSanctionDM(
        target.user,
        message.guild,
        'warn',
        reason
      );

      const notification = makeEmbed(
        '⚠️ ADVERTENCIA REGISTRADA',
        `Se ha registrado una advertencia para ${target}.`,
        WARNING
      ).addFields(
        { name: '👤 Usuario', value: target.user.tag, inline: true },
        { name: '🛡️ Moderador', value: message.author.tag, inline: true },
        { name: '📝 Motivo', value: reason },
        { name: '📨 MD', value: dmSent ? 'Enviado' : 'No disponible', inline: true },
        { name: '📊 Advertencias', value: String(warnings[key].length), inline: true }
      );

      return message.reply({ embeds: [notification] });
    }

    // WARNINGS
    if (command === 'warnings') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
        return fail(message, 'Necesitas **Moderar miembros**.');
      }

      if (!target) return fail(message, 'Menciona a un usuario.');

      const list = warnings[`${message.guild.id}:${target.id}`] || [];

      const description = list.length
        ? list.map((item, index) =>
          `**${index + 1}.** ${item.reason}\n> Moderador: ${item.moderator}`
        ).join('\n\n')
        : 'Este usuario no tiene advertencias registradas.';

      return message.reply({
        embeds: [
          makeEmbed(`📂 Historial de ${target.user.tag}`, description, WARNING)
        ]
      });
    }

    // CLEARWARNINGS
    if (command === 'clearwarnings') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return fail(message, 'Necesitas **Gestionar servidor**.');
      }

      if (!target) return fail(message, 'Menciona a un usuario.');

      delete warnings[`${message.guild.id}:${target.id}`];
      saveWarnings();

      return success(
        message,
        '🧹 HISTORIAL LIMPIADO',
        `Se eliminaron las advertencias de ${target}.`
      );
    }

    // TIMEOUT
    if (command === 'timeout') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.ModerateMembers
      );

      if (issue) return fail(message, issue);

      const time = parseDuration(args[1]);

      if (!time) {
        return fail(message, 'Formato: `-timeout @usuario 10m razón`');
      }

      if (time > 28 * 86400000) {
        return fail(message, 'El máximo permitido es 28 días.');
      }

      const reason = getReason(args, 2);

      await target.timeout(time, reason);

      const dmSent = await sendSanctionDM(
        target.user,
        message.guild,
        'timeout',
        reason,
        args[1]
      );

      return message.reply({
        embeds: [
          makeEmbed(
            '🔇 TIMEOUT APLICADO',
            `**Usuario:** ${target}\n` +
            `**Duración:** ${args[1]}\n` +
            `**Motivo:** ${reason}\n` +
            `**MD:** ${dmSent ? 'Enviado' : 'No disponible'}`,
            DANGER
          )
        ]
      });
    }

    // UNTIMEOUT
    if (command === 'untimeout') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.ModerateMembers
      );

      if (issue) return fail(message, issue);

      const reason = getReason(args, 1);

      await target.timeout(null, reason);

      const dmSent = await sendSanctionDM(
        target.user,
        message.guild,
        'untimeout',
        reason
      );

      return success(
        message,
        '🔊 TIMEOUT RETIRADO',
        `**Usuario:** ${target}\n**Motivo:** ${reason}\n**MD:** ${dmSent ? 'Enviado' : 'No disponible'}`
      );
    }

    // KICK
    if (command === 'kick') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.KickMembers
      );

      if (issue) return fail(message, issue);

      const reason = reasonFromSecond;

      const dmSent = await sendSanctionDM(
        target.user,
        message.guild,
        'kick',
        reason
      );

      await target.kick(reason);

      return message.reply({
        embeds: [
          makeEmbed(
            '👢 USUARIO EXPULSADO',
            `**Usuario:** ${target.user.tag}\n` +
            `**Motivo:** ${reason}\n` +
            `**MD:** ${dmSent ? 'Enviado' : 'No disponible'}`,
            DANGER
          )
        ]
      });
    }

    // BAN
    if (command === 'ban') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.BanMembers
      );

      if (issue) return fail(message, issue);

      const reason = reasonFromSecond;

      const dmSent = await sendSanctionDM(
        target.user,
        message.guild,
        'ban',
        reason
      );

      await target.ban({ reason });

      return message.reply({
        embeds: [
          makeEmbed(
            '🔨 USUARIO BANEADO',
            `**Usuario:** ${target.user.tag}\n` +
            `**Motivo:** ${reason}\n` +
            `**MD:** ${dmSent ? 'Enviado' : 'No disponible'}`,
            DANGER
          )
        ]
      });
    }

    // UNBAN
    if (command === 'unban') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.BanMembers)) {
        return fail(message, 'Necesitas **Banear miembros**.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.BanMembers)) {
        return fail(message, 'A Biuter JR le falta **Banear miembros**.');
      }

      const id = args[0];

      if (!/^\d{17,20}$/.test(id || '')) {
        return fail(message, 'Uso: `-unban ID razón`');
      }

      const reason = getReason(args, 1);

      await message.guild.members.unban(id, reason);

      return success(
        message,
        '🔓 USUARIO DESBANEADO',
        `**ID:** ${id}\n**Motivo:** ${reason}`
      );
    }

    // CLEAR
    if (command === 'clear' || command === 'purge') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
        return fail(message, 'Necesitas **Gestionar mensajes**.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
        return fail(message, 'A Biuter JR le falta **Gestionar mensajes**.');
      }

      const amount = Number(args[0]);

      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        return fail(message, 'Usa una cantidad entre 1 y 100. Ejemplo: `-clear 25`');
      }

      const deleted = await message.channel.bulkDelete(amount, true);

      return success(
        message,
        '🧹 LIMPIEZA COMPLETADA',
        `Se eliminaron **${deleted.size}** mensajes.`
      );
    }

    // LOCK / UNLOCK
    if (command === 'lock' || command === 'unlock') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
        return fail(message, 'Necesitas **Gestionar canales**.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
        return fail(message, 'A Biuter JR le falta **Gestionar canales**.');
      }

      const locked = command === 'lock';

      await message.channel.permissionOverwrites.edit(
        message.guild.roles.everyone,
        { SendMessages: !locked }
      );

      return success(
        message,
        locked ? '🔒 CANAL BLOQUEADO' : '🔓 CANAL DESBLOQUEADO',
        locked
          ? 'Los miembros ya no pueden escribir en este canal.'
          : 'Se restauró el permiso de escritura.'
      );
    }

    // SLOWMODE
    if (command === 'slowmode') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
        return fail(message, 'Necesitas **Gestionar canales**.');
      }

      const seconds = Number(args[0]);

      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600) {
        return fail(message, 'Usa un número entre 0 y 21600 segundos.');
      }

      await message.channel.setRateLimitPerUser(seconds);

      return success(
        message,
        '🐢 MODO LENTO',
        seconds === 0
          ? 'Modo lento desactivado.'
          : `Espera de **${seconds} segundos** entre mensajes.`
      );
    }

    // ROLEADD / ROLEREMOVE
    if (command === 'roleadd' || command === 'roleremove') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
        return fail(message, 'Necesitas **Gestionar roles**.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
        return fail(message, 'A Biuter JR le falta **Gestionar roles**.');
      }

      const role = message.mentions.roles.first();

      if (!target || !role) {
        return fail(message, `Uso: -${command} @usuario @rol`);
      }

      if (
        role.managed ||
        role.id === message.guild.id ||
        role.position >= message.guild.members.me.roles.highest.position
      ) {
        return fail(message, 'No puedo gestionar ese rol por su jerarquía.');
      }

      if (
        message.author.id !== message.guild.ownerId &&
        role.position >= message.member.roles.highest.position
      ) {
        return fail(message, 'Tu rol debe estar por encima del rol indicado.');
      }

      if (command === 'roleadd') {
        await target.roles.add(role);
      } else {
        await target.roles.remove(role);
      }

      return success(
        message,
        command === 'roleadd' ? '➕ ROL AÑADIDO' : '➖ ROL RETIRADO',
        `${role} ${command === 'roleadd' ? 'se añadió a' : 'se retiró de'} ${target}.`
      );
    }

    // USERINFO
    if (command === 'userinfo' || command === 'user') {
      const selected = target || message.member;

      return message.reply({
        embeds: [
          makeEmbed(
            `👤 PERFIL • ${selected.user.tag}`,
            `**ID:** ${selected.id}\n` +
            `**Cuenta creada:** <t:${Math.floor(selected.user.createdTimestamp / 1000)}:D>\n` +
            `**Entró al servidor:** <t:${Math.floor(selected.joinedTimestamp / 1000)}:D>\n` +
            `**Roles:** ${selected.roles.cache.filter(role => role.id !== message.guild.id).map(role => role.toString()).slice(0, 15).join(', ') || 'Ninguno'}`
          ).setThumbnail(selected.user.displayAvatarURL())
        ]
      });
    }

    // SERVERINFO
    if (command === 'serverinfo' || command === 'server') {
      const guild = message.guild;
      const owner = await guild.fetchOwner();

      return message.reply({
        embeds: [
          makeEmbed(
            `🏠 ${guild.name}`,
            `**Propietario:** ${owner.user.tag}\n` +
            `**Miembros:** ${guild.memberCount}\n` +
            `**Canales:** ${guild.channels.cache.size}\n` +
            `**Roles:** ${guild.roles.cache.size}\n` +
            `**ID:** ${guild.id}\n` +
            `**Creado:** <t:${Math.floor(guild.createdTimestamp / 1000)}:D>`
          ).setThumbnail(guild.iconURL())
        ]
      });
    }

    // AVATAR
    if (command === 'avatar') {
      const user = target ? target.user : message.author;
      const url = user.displayAvatarURL({ size: 1024 });

      return message.reply({
        embeds: [
          makeEmbed(
            `🖼️ AVATAR • ${user.tag}`,
            `[Abrir imagen](${url})`
          ).setImage(url)
        ]
      });
    }

    // POLL
    if (command === 'poll' || command === 'encuesta') {
      const parts = args.join(' ').split('|').map(x => x.trim()).filter(Boolean);

      if (parts.length < 3 || parts.length > 6) {
        return fail(message, 'Uso: `-poll pregunta | opción 1 | opción 2`');
      }

      const emojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

      const poll = await message.channel.send({
        embeds: [
          makeEmbed(
            '📊 NUEVA ENCUESTA',
            `**${parts[0]}**\n\n` +
            parts.slice(1).map((x, i) => `${emojis[i]} ${x}`).join('\n') +
            `\n\nCreada por ${message.author}`
          )
        ]
      });

      for (let i = 0; i < parts.length - 1; i++) {
        await poll.react(emojis[i]);
      }

      return;
    }

    // 8BALL
    if (command === '8ball') {
      if (!args.length) return fail(message, 'Escribe una pregunta.');

      const answers = [
        'Sí, definitivamente.',
        'Todo apunta a que sí.',
        'Puede ser.',
        'No parece probable.',
        'Mejor pregunta más tarde.',
        'Las señales son positivas.'
      ];

           return replyEmbed(
        message,
        '🎱 BOLA MÁGICA',
        `**Pregunta:** ${args.join(' ')}\n\n**Respuesta:** ${answers[Math.floor(Math.random() * answers.length)]}`
      );
    }

    // DADO
    if (command === 'dado') {
      const number = Math.floor(Math.random() * 6) + 1;

      return replyEmbed(
        message,
        '🎲 LANZAMIENTO',
        `${message.author} obtuvo **${number}**.`
      );
    }

    // MONEDA
    if (command === 'coinflip') {
      const result = Math.random() < 0.5 ? 'Cara' : 'Cruz';

      return replyEmbed(
        message,
        '🪙 MONEDA',
        `${message.author} obtuvo **${result}**.`
      );
    }

    // SORTEO
    if (command === 'sorteo') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return fail(message, 'Necesitas **Gestionar servidor**.');
      }

      if (args[0]?.toLowerCase() !== 'personalizado') {
        return fail(message, 'Uso: `-sorteo personalizado 10m 1 Nitro`');
      }

      const time = parseDuration(args[1], false);
      const winnersCount = Number(args[2]);
      const prize = args.slice(3).join(' ').trim();

      if (
        !time ||
        time > 7 * 86400000 ||
        !Number.isInteger(winnersCount) ||
        winnersCount < 1 ||
        winnersCount > 20 ||
        !prize
      ) {
        return fail(message, 'Revisa la duración, los ganadores y el premio.');
      }

      const endAt = Date.now() + time;

      const post = await message.channel.send({
        embeds: [
          makeEmbed(
            '🎉 ¡SORTEO ACTIVO!',
            `**Premio:** ${prize}\n` +
            `**Ganadores:** ${winnersCount}\n` +
            `**Finaliza:** <t:${Math.floor(endAt / 1000)}:R>\n\n` +
            'Reacciona con 🎉 para participar.',
            0xEB459E
          )
        ]
      });

      await post.react('🎉');

      setTimeout(async () => {
        try {
          const giveaway = await message.channel.messages.fetch(post.id);
          const reaction = giveaway.reactions.cache.get('🎉');
          const users = reaction ? await reaction.users.fetch() : new Map();

          const participants = [...users.values()].filter(user => !user.bot);
          const winners = [];

          while (participants.length && winners.length < winnersCount) {
            const index = Math.floor(Math.random() * participants.length);
            winners.push(participants.splice(index, 1)[0]);
          }

          const result = winners.length
            ? `**Premio:** ${prize}\n**Ganador(es):** ${winners.map(user => `<@${user.id}>`).join(', ')}`
            : `El sorteo de **${prize}** terminó sin participantes.`;

          await message.channel.send({
            embeds: [
              makeEmbed('🏁 SORTEO FINALIZADO', result, 0xEB459E)
            ]
          });
        } catch (error) {
          console.error('Error finalizando sorteo:', error);
        }
      }, time);

      return;
    }

  } catch (error) {
    console.error(`Error en el comando -${command}:`, error);

    return fail(
      message,
      'Ocurrió un error. Revisa los permisos y la jerarquía de roles.'
    );
  }
});

client.on('error', console.error);

process.on('unhandledRejection', error => {
  console.error('Promesa rechazada:', error);
});

if (!process.env.DISCORD_TOKEN) {
  console.error('Falta configurar DISCORD_TOKEN en FadeHost.');
} else {
  client.login(process.env.DISCORD_TOKEN);
}
  
