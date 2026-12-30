

    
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

function embed(title, description, color = COLOR) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'Biuter JR • Sistema de administración' })
    .setTimestamp();
}

function reply(message, title, description, color = COLOR) {
  return message.reply({
    embeds: [embed(title, description, color)]
  });
}

function error(message, description) {
  return reply(message, '⚠️ Error', description, DANGER);
}

function success(message, title, description) {
  return reply(message, title, description, SUCCESS);
}

function duration(value) {
  const match = String(value || '').match(/^(\d+)(s|m|h|d)$/i);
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

function member(message) {
  return message.mentions.members.first() || null;
}

function reason(args, start = 1) {
  return args.slice(start).join(' ').trim() || 'Sin razón especificada';
}

function checkModeration(message, target, permission) {
  const guild = message.guild;
  const moderator = message.member;
  const bot = guild.members.me;

  if (!target) return 'Debes mencionar a un usuario.';
  if (target.id === message.author.id) return 'No puedes moderarte a ti mismo.';
  if (target.id === client.user.id) return 'No puedes moderar al bot.';
  if (target.id === guild.ownerId) return 'No puedes moderar al propietario.';

  if (!moderator.permissions.has(permission)) {
    return 'No tienes el permiso necesario.';
  }

  if (!bot || !bot.permissions.has(permission)) {
    return 'A Biuter JR le falta el permiso necesario.';
  }

  if (
    message.author.id !== guild.ownerId &&
    target.roles.highest.position >= moderator.roles.highest.position
  ) {
    return 'Tu rol debe estar por encima del usuario.';
  }

  if (target.roles.highest.position >= bot.roles.highest.position) {
    return 'El rol de Biuter JR debe estar por encima del usuario.';
  }

  return null;
}

async function sendDM(user, guild, type, reasonText, extra = '') {
  const descriptions = {
    warn: 'Has recibido una advertencia.',
    timeout: 'Se te ha aplicado un timeout.',
    untimeout: 'Se retiró tu timeout.',
    kick: 'Has sido expulsado del servidor.',
    ban: 'Has sido baneado del servidor.'
  };

  try {
    await user.send({
      embeds: [
        embed(
          `📋 Aviso de moderación • ${guild.name}`,
          `**${descriptions[type]}**\n\n**Motivo:** ${reasonText}\n${extra ? `**Duración:** ${extra}` : ''}`,
          type === 'warn' ? WARNING : DANGER
        )
      ]
    });

    return true;
  } catch {
    return false;
  }
}

client.once('ready', () => {
  console.log(`Biuter JR conectado como ${client.user.tag}`);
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

  const target = member(message);

  try {

    // AYUDA
    if (command === 'help' || command === 'ayuda') {
      const help = embed(
        '🤖 BIUTER JR • COMANDOS',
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
      if (!target) return error(message, 'Menciona a un usuario.');

      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
        return error(message, 'Necesitas Gestionar mensajes.');
      }

      if (
        target.id === message.author.id ||
        target.id === client.user.id
      ) {
        return error(message, 'No puedes advertirte a ti mismo ni al bot.');
      }

      if (
        message.author.id !== message.guild.ownerId &&
        target.roles.highest.position >= message.member.roles.highest.position
      ) {
        return error(message, 'Tu rol debe estar por encima del usuario.');
      }

      const why = reason(args, 1);
      const key = `${message.guild.id}:${target.id}`;

      warnings[key] ||= [];
      warnings[key].push({
        reason: why,
        moderator: message.author.tag,
        date: new Date().toISOString()
      });

      saveWarnings();

      const dm = await sendDM(target.user, message.guild, 'warn', why);

      return reply(
        message,
        '⚠️ ADVERTENCIA REGISTRADA',
        `**Usuario:** ${target}\n` +
        `**Moderador:** ${message.author}\n` +
        `**Motivo:** ${why}\n` +
        `**Advertencias:** ${warnings[key].length}\n` +
        `**MD:** ${dm ? 'Enviado' : 'No disponible'}`,
        WARNING
      );
    }

    // WARNINGS
    if (command === 'warnings') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ModerateMembers)) {
        return error(message, 'Necesitas Moderar miembros.');
      }

      if (!target) return error(message, 'Menciona a un usuario.');

      const list = warnings[`${message.guild.id}:${target.id}`] || [];

      const description = list.length
        ? list.map((item, index) =>
          `**${index + 1}.** ${item.reason}\n> Moderador: ${item.moderator}`
        ).join('\n\n')
        : 'Este usuario no tiene advertencias.';

      return reply(
        message,
        `📂 HISTORIAL • ${target.user.tag}`,
        description,
        WARNING
      );
    }

    // CLEARWARNINGS
    if (command === 'clearwarnings') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return error(message, 'Necesitas Gestionar servidor.');
      }

      if (!target) return error(message, 'Menciona a un usuario.');

      delete warnings[`${message.guild.id}:${target.id}`];
      saveWarnings();

      return success(
        message,
        '🧹 HISTORIAL LIMPIADO',
        `Se borraron las advertencias de ${target}.`
      );
    }

    // TIMEOUT
    if (command === 'timeout') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.ModerateMembers
      );

      if (issue) return error(message, issue);

      const time = duration(args[1]);

      if (!time) {
        return error(message, 'Formato: `-timeout @usuario 10m razón`');
      }

      if (time > 28 * 86400000) {
        return error(message, 'El máximo es 28 días.');
      }

      const why = reason(args, 2);

      await target.timeout(time, why);

      const dm = await sendDM(
        target.user,
        message.guild,
        'timeout',
        why,
        args[1]
      );

      return reply(
        message,
        '🔇 TIMEOUT APLICADO',
        `**Usuario:** ${target}\n` +
        `**Duración:** ${args[1]}\n` +
        `**Motivo:** ${why}\n` +
        `**MD:** ${dm ? 'Enviado' : 'No disponible'}`,
        DANGER
      );
    }

    // UNTIMEOUT
    if (command === 'untimeout') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.ModerateMembers
      );

      if (issue) return error(message, issue);

      const why = reason(args, 1);

      await target.timeout(null, why);

      const dm = await sendDM(
        target.user,
        message.guild,
        'untimeout',
        why
      );

      return reply(
        message,
        '🔊 TIMEOUT RETIRADO',
        `**Usuario:** ${target}\n**Motivo:** ${why}\n**MD:** ${dm ? 'Enviado' : 'No disponible'}`,
        SUCCESS
      );
    }

    // KICK
    if (command === 'kick') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.KickMembers
      );

      if (issue) return error(message, issue);

      const why = reason(args, 1);
      const dm = await sendDM(target.user, message.guild, 'kick', why);

      await target.kick(why);

      return reply(
        message,
        '👢 USUARIO EXPULSADO',
        `**Usuario:** ${target.user.tag}\n` +
        `**Motivo:** ${why}\n` +
        `**MD:** ${dm ? 'Enviado' : 'No disponible'}`,
        DANGER
      );
    }

    // BAN
    if (command === 'ban') {
      const issue = checkModeration(
        message,
        target,
        PermissionsBitField.Flags.BanMembers
      );

      if (issue) return error(message, issue);

      const why = reason(args, 1);
      const dm = await sendDM(target.user, message.guild, 'ban', why);

      await target.ban({ reason: why });

      return reply(
        message,
        '🔨 USUARIO BANEADO',
        `**Usuario:** ${target.user.tag}\n` +
        `**Motivo:** ${why}\n` +
        `**MD:** ${dm ? 'Enviado' : 'No disponible'}`,
        DANGER
      );
    }

    // UNBAN
    if (command === 'unban') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.BanMembers)) {
        return error(message, 'Necesitas Banear miembros.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.BanMembers)) {
        return error(message, 'A Biuter JR le falta Banear miembros.');
      }

      const id = args[0];

      if (!/^\d{17,20}$/.test(id || '')) {
        return error(message, 'Uso: `-unban ID razón`');
      }

      const why = reason(args, 1);

      await message.guild.members.unban(id, why);

      return success(
        message,
        '🔓 USUARIO DESBANEADO',
        `**ID:** ${id}\n**Motivo:** ${why}`
      );
    }

    // CLEAR
    if (command === 'clear' || command === 'purge') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
        return error(message, 'Necesitas Gestionar mensajes.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
        return error(message, 'A Biuter JR le falta Gestionar mensajes.');
      }

      const amount = Number(args[0]);

      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        return error(message, 'Usa `-clear 25` (entre 1 y 100).');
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
        return error(message, 'Necesitas Gestionar canales.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
        return error(message, 'A Biuter JR le falta Gestionar canales.');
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
        return error(message, 'Necesitas Gestionar canales.');
      }

      const seconds = Number(args[0]);

      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600) {
        return error(message, 'Usa un número entre 0 y 21600.');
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
        return error(message, 'Necesitas Gestionar roles.');
      }

      if (!message.guild.members.me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
        return error(message, 'A Biuter JR le falta Gestionar roles.');
      }

      const selectedMember = target;
      const role = message.mentions.roles.first();

      if (!selectedMember || !role) {
        return error(message, `Uso: \`-${command} @usuario @rol\``);
      }

      if (
        role.managed ||
        role.id === message.guild.id ||
        role.position >= message.guild.members.me.roles.highest.position
      ) {
        return error(message, 'No puedo gestionar ese rol por su jerarquía.');
      }

      if (
        message.author.id !== message.guild.ownerId &&
        role.position >= message.member.roles.highest.position
      ) {
        return error(message, 'Tu rol debe estar por encima del rol indicado.');
      }

      if (command === 'roleadd') {
        await selectedMember.roles.add(role);
      } else {
        await selectedMember.roles.remove(role);
      }

      return success(
        message,
        command === 'roleadd' ? '➕ ROL AÑADIDO' : '➖ ROL RETIRADO',
        `${role} ${command === 'roleadd' ? 'se añadió a' : 'se retiró de'} ${selectedMember}.`
      );
    }

    // USERINFO
    if (command === 'userinfo' || command === 'user') {
      const selectedMember = target || message.member;

      return message.reply({
        embeds: [
          embed(
            `👤 PERFIL • ${selectedMember.user.tag}`,
            `**ID:** ${selectedMember.id}\n` +
            `**Cuenta creada:** <t:${Math.floor(selectedMember.user.createdTimestamp / 1000)}:D>\n` +
            `**Entró al servidor:** <t:${Math.floor(selectedMember.joinedTimestamp / 1000)}:D>\n` +
            `**Roles:** ${selectedMember.roles.cache.filter(r => r.id !== message.guild.id).map(r => r.toString()).slice(0, 15).join(', ') || 'Ninguno'}`
          ).setThumbnail(selectedMember.user.displayAvatarURL())
        ]
      });
    }

    // SERVERINFO
    if (command === 'serverinfo' || command === 'server') {
      const guild = message.guild;
      const owner = await guild.fetchOwner();

      return message.reply({
        embeds: [
          embed(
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
          embed(`🖼️ AVATAR • ${user.tag}`, `[Abrir imagen](${url})`)
            .setImage(url)
        ]
      });
    }

    // ENCUESTA
    if (command === 'poll' || command === 'encuesta') {
      const parts = args.join(' ').split('|').map(x => x.trim()).filter(Boolean);

      if (parts.length < 3 || parts.length > 6) {
        return error(message, 'Uso: `-poll pregunta | opción 1 | opción 2`');
      }

      const emojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

      const poll = await message.channel.send({
        embeds: [
          embed(
            '📊 NUEVA ENCUESTA',
            `**${parts[0]}**\n\n${parts.slice(1).map((x, i) => `${emojis[i]} ${x}`).join('\n')}\n\nCreada por ${message.author}`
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
      if (!args.length) return error(message, 'Escribe una pregunta.');

      const answers = [
        'Sí, definitivamente.',
        'Todo apunta a que sí.',
        'Puede ser.',
        'No parece probable.',
        'Mejor pregunta más tarde.',
        'Las señales son positivas.'
      ];

      return reply(
        message,
        '🎱 BOLA MÁGICA',
        `**Pregunta:** ${args.join(' ')}\n\n**Respuesta:** ${answers[Math.floor(Math.random() * answers.length)]}`
      );
    }

    // DADO
    if (command === 'dado') {
      const number = Math.floor(Math.random() * 6) + 1;

      return reply(
        message,
        '🎲 LANZAMIENTO',
        `${message.author} obtuvo **${number}**.`
      );
    }

    // MONEDA
    if (command === 'coinflip') {
      const result = Math.random() < 0.5 ? 'Cara' : 'Cruz';

      return reply(
        message,
        '🪙 MONEDA',
        `${message.author} obtuvo **${result}**.`
      );
    }

    // SORTEO
    if (command === 'sorteo') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return error(message, 'Necesitas Gestionar servidor.');
      }

      if (args[0]?.toLowerCase() !== 'personalizado') {
        return error(message, 'Uso: `-sorteo personalizado 10m 1 Nitro`');
      }

      const time = duration(args[1]);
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
        return error(message, 'Revisa la duración, los ganadores y el premio.');
      }

      const end = Date.now() + time;

      const post = await message.channel.send({
        embeds: [
          embed(
            '🎉 ¡SORTEO ACTIVO!',
            `**Premio:** ${prize}\n` +
            `**Ganadores:** ${winnersCount}\n` +
            `**Finaliza:** <t:${Math.floor(end / 1000)}:R>\n\n` +
            'Reacciona con 🎉 para participar.',
            0xE