// ==========================================
// BIUTER JR 1.6
// PARTE 1/5 - CONFIGURACIÓN Y SISTEMA BASE
// ==========================================

const {
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  REST,
  Routes,
  SlashCommandBuilder,
  ActivityType
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

// ==========================================
// CONFIGURACIÓN
// ==========================================

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GIPHY_API_KEY = process.env.GIPHY_API_KEY || '';

const PREFIXES = ['-', '?'];

if (!TOKEN) {
  throw new Error('Falta configurar DISCORD_TOKEN.');
}

if (!CLIENT_ID) {
  throw new Error('Falta configurar CLIENT_ID.');
}

// ==========================================
// CLIENTE DISCORD
// ==========================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ]
});

// ==========================================
// BASE DE DATOS JSON
// ==========================================

const dataFolder = path.join(__dirname, 'data');

if (!fs.existsSync(dataFolder)) {
  fs.mkdirSync(dataFolder, { recursive: true });
}

function loadJSON(file) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '{}', 'utf8');
      return {};
    }

    const content = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(content);

    if (
      data === null ||
      typeof data !== 'object' ||
      Array.isArray(data)
    ) {
      return {};
    }

    return data;

  } catch (error) {
    console.error(`Error leyendo ${file}:`, error);
    return {};
  }
}

function saveJSON(file, data) {
  try {
    fs.writeFileSync(
      file,
      JSON.stringify(data, null, 2),
      'utf8'
    );

    return true;

  } catch (error) {
    console.error(`Error guardando ${file}:`, error);
    return false;
  }
}

// ==========================================
// SISTEMA DE ADVERTENCIAS
// ==========================================

const warningsFile = path.join(dataFolder, 'warnings.json');

const warnings = loadJSON(warningsFile);

function saveWarnings() {
  return saveJSON(warningsFile, warnings);
}

// ==========================================
// SISTEMA DE EMBEDS
// ==========================================

function createEmbed(
  title,
  description,
  color = 0x5865F2
) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

async function errorMessage(message, description) {
  return message.reply({
    embeds: [
      createEmbed(
        'Error',
        description,
        0xED4245
      )
    ],
    allowedMentions: {
      repliedUser: false
    }
  });
}

async function successMessage(message, description) {
  return message.reply({
    embeds: [
      createEmbed(
        'Correcto',
        description,
        0x57F287
      )
    ],
    allowedMentions: {
      repliedUser: false
    }
  });
}

// ==========================================
// COMPROBACIÓN DE PERMISOS
// ==========================================

async function checkModeration(message, permission) {
  if (!message.guild || !message.member) {
    await errorMessage(
      message,
      'Este comando solo funciona dentro de un servidor.'
    );
    return false;
  }

  if (!message.member.permissions.has(permission)) {
    await errorMessage(
      message,
      'No tienes permiso para realizar esta acción.'
    );
    return false;
  }

  const botMember = message.guild.members.me;

  if (!botMember || !botMember.permissions.has(permission)) {
    await errorMessage(
      message,
      'No tengo los permisos necesarios.'
    );
    return false;
  }

  return true;
}

// ==========================================
// JERARQUÍA DE ROLES
// ==========================================

function canModerateTarget(message, target) {
  if (!message.guild || !message.member || !target) {
    return false;
  }

  const guild = message.guild;
  const author = message.member;
  const botMember = guild.members.me;

  if (!botMember) return false;

  // No moderar al dueño del servidor.
  if (target.id === guild.ownerId) return false;

  // No moderarse a sí mismo.
  if (target.id === message.author.id) return false;

  // El bot debe tener un rol superior.
  if (
    target.roles.highest.position >=
    botMember.roles.highest.position
  ) {
    return false;
  }

  // El moderador debe tener un rol superior.
  if (
    author.id !== guild.ownerId &&
    target.roles.highest.position >=
    author.roles.highest.position
  ) {
    return false;
  }

  return true;
}

// ==========================================
// SISTEMA DE ARGUMENTOS
// ==========================================

function getReason(args, start = 1) {
  return args.slice(start).join(' ') ||
    'Sin razón especificada';
}

// ==========================================
// SISTEMA DE DURACIONES
// ==========================================

function getDuration(input) {
  const match = String(input || '')
    .match(/^(\d+)(s|m|h|d)$/i);

  if (!match) return null;

  const amount = Number(match[1]);

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return null;
  }

  const units = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };

  const duration =
    amount * units[match[2].toLowerCase()];

  // Discord permite timeouts de hasta 28 días.
  if (
    !Number.isSafeInteger(duration) ||
    duration < 1000 ||
    duration > 28 * 24 * 60 * 60 * 1000
  ) {
    return null;
  }

  return duration;
}

// ==========================================
// FIN PARTE 1/5
// ==========================================
  // ==========================================
// BIUTER JR 1.6
// PARTE 2/5 - MODERACIÓN
// ==========================================

// ==========================================
// ADVERTIR USUARIO
// ==========================================

async function commandWarn(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona al usuario que deseas advertir.');
  }

  if (!canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes moderar a ese usuario.');
  }

  const reason = getReason(args, 1);
  const guildId = message.guild.id;
  const userId = target.id;

  if (!warnings[guildId]) warnings[guildId] = {};
  if (!warnings[guildId][userId]) warnings[guildId][userId] = [];

  warnings[guildId][userId].push({
    reason,
    moderator: message.author.id,
    date: new Date().toISOString()
  });

  if (!saveWarnings()) {
    warnings[guildId][userId].pop();
    return errorMessage(message, 'No pude guardar la advertencia.');
  }

  await target.send({
    embeds: [
      createEmbed(
        'Has recibido una advertencia',
        `**Servidor:** ${message.guild.name}\n**Razón:** ${reason}`,
        0xED4245
      )
    ]
  }).catch(() => null);

  return successMessage(
    message,
    `${target.user.tag} recibió una advertencia.\nTotal: ${warnings[guildId][userId].length}`
  );
}

// ==========================================
// VER ADVERTENCIAS
// ==========================================

async function commandWarnings(message, args) {
  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona al usuario.');
  }

  const userWarnings =
    warnings[message.guild.id]?.[target.id] || [];

  if (!userWarnings.length) {
    return successMessage(message, `${target.user.tag} no tiene advertencias.`);
  }

  const description = userWarnings
    .slice(-10)
    .map((warning, index) => {
      const date = new Date(warning.date);

      return `**${index + 1}.** ${warning.reason}\nModerador: <@${warning.moderator}>\nFecha: <t:${Math.floor(date.getTime() / 1000)}:R>`;
    })
    .join('\n\n');

  return message.reply({
    embeds: [
      createEmbed(
        `Advertencias de ${target.user.username}`,
        description,
        0xFEE75C
      )
    ]
  });
}

// ==========================================
// LIMPIAR ADVERTENCIAS
// ==========================================

async function commandClearWarnings(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona al usuario.');
  }

  if (!warnings[message.guild.id]?.[target.id]?.length) {
    return errorMessage(message, 'Ese usuario no tiene advertencias.');
  }

  const previous = warnings[message.guild.id][target.id];

  delete warnings[message.guild.id][target.id];

  if (!saveWarnings()) {
    warnings[message.guild.id][target.id] = previous;
    return errorMessage(message, 'No pude guardar los cambios.');
  }

  return successMessage(
    message,
    `Se eliminaron las advertencias de ${target.user.tag}.`
  );
}

// ==========================================
// EXPULSAR USUARIO
// ==========================================

async function commandKick(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.KickMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona al usuario que deseas expulsar.');
  }

  if (!canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes expulsar a ese usuario.');
  }

  const reason = getReason(args, 1);

  try {
    await target.kick(reason);

    return successMessage(
      message,
      `**${target.user.tag}** fue expulsado.\nRazón: ${reason}`
    );
  } catch (error) {
    console.error('Error en kick:', error);
    return errorMessage(message, 'No pude expulsar al usuario.');
  }
}

// ==========================================
// BANEAR USUARIO
// ==========================================

async function commandBan(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.BanMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona al usuario que deseas banear.');
  }

  if (!canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes banear a ese usuario.');
  }

  const reason = getReason(args, 1);

  try {
    await target.ban({ reason });

    return successMessage(
      message,
      `**${target.user.tag}** fue baneado.\nRazón: ${reason}`
    );
  } catch (error) {
    console.error('Error en ban:', error);
    return errorMessage(message, 'No pude banear al usuario.');
  }
}

// ==========================================
// TIMEOUT
// ==========================================

async function commandTimeout(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona al usuario.');
  }

  if (!canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes aplicar timeout a ese usuario.');
  }

  const duration = getDuration(args[1]);

  if (!duration) {
    return errorMessage(
      message,
      'Duración inválida. Ejemplos: 10m, 2h, 1d. Máximo: 28d.'
    );
  }

  const reason = getReason(args, 2);

  try {
    await target.timeout(duration, reason);

    return successMessage(
      message,
      `Timeout aplicado a **${target.user.tag}**.\nDuración: ${args[1]}\nRazón: ${reason}`
    );
  } catch (error) {
    console.error('Error en timeout:', error);
    return errorMessage(message, 'No pude aplicar el timeout.');
  }
}

// ==========================================
// QUITAR TIMEOUT
// ==========================================

async function commandUntimeout(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona al usuario.');
  }

  if (!canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes quitarle el timeout a ese usuario.');
  }

  try {
    await target.timeout(null, 'Timeout retirado por moderación.');

    return successMessage(
      message,
      `Se retiró el timeout de **${target.user.tag}**.`
    );
  } catch (error) {
    console.error('Error quitando timeout:', error);
    return errorMessage(message, 'No pude retirar el timeout.');
  }
}

// ==========================================
// QUITAR BAN
// ==========================================

async function commandUnban(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.BanMembers
  )) return;

  const userId = args[0];

  if (!/^\d{17,20}$/.test(userId || '')) {
    return errorMessage(message, 'Escribe un ID de usuario válido.');
  }

  const reason = getReason(args, 1);

  try {
    await message.guild.members.unban(userId, reason);

    return successMessage(
      message,
      `Se retiró el ban del usuario con ID **${userId}**.\nRazón: ${reason}`
    );
  } catch (error) {
    console.error('Error en unban:', error);
    return errorMessage(message, 'No pude quitar el ban. Comprueba el ID.');
  }
}

// ==========================================
// LIMPIAR MENSAJES
// ==========================================

async function commandClear(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageMessages
  )) return;

  const amount = Number(args[0]);

  if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
    return errorMessage(message, 'Indica una cantidad entre 1 y 100.');
  }

  try {
    const deleted = await message.channel.bulkDelete(amount, true);

    const reply = await message.channel.send({
      embeds: [
        createEmbed(
          'Mensajes eliminados',
          `Se eliminaron **${deleted.size}** mensajes.`
        )
      ]
    });

    setTimeout(() => reply.delete().catch(() => {}), 5000);

  } catch (error) {
    console.error('Error en clear:', error);
    return errorMessage(message, 'No pude eliminar los mensajes.');
  }
}

// ==========================================
// FIN PARTE 2/5
// ==========================================
// ==========================================
// BIUTER JR 1.6
// PARTE 3/5 - ADMINISTRACIÓN Y UTILIDAD
// ==========================================

// ==========================================
// AÑADIR ROL
// ==========================================

async function commandRoleAdd(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageRoles
  )) return;

  const target = message.mentions.members.first();
  const role = message.mentions.roles.first();

  if (!target || !role) {
    return errorMessage(message, 'Uso: -roleadd @usuario @rol');
  }

  if (!canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes modificar los roles de ese usuario.');
  }

  const bot = message.guild.members.me;

  if (
    role.managed ||
    role.position >= bot.roles.highest.position ||
    role.position >= message.member.roles.highest.position
  ) {
    return errorMessage(message, 'No puedo asignar ese rol por su jerarquía.');
  }

  try {
    await target.roles.add(role);
    return successMessage(message, `Se asignó ${role} a ${target}.`);
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude asignar el rol.');
  }
}

// ==========================================
// QUITAR ROL
// ==========================================

async function commandRoleRemove(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageRoles
  )) return;

  const target = message.mentions.members.first();
  const role = message.mentions.roles.first();

  if (!target || !role) {
    return errorMessage(message, 'Uso: -roleremove @usuario @rol');
  }

  if (!canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes modificar los roles de ese usuario.');
  }

  const bot = message.guild.members.me;

  if (
    role.managed ||
    role.position >= bot.roles.highest.position ||
    role.position >= message.member.roles.highest.position
  ) {
    return errorMessage(message, 'No puedo retirar ese rol por su jerarquía.');
  }

  try {
    await target.roles.remove(role);
    return successMessage(message, `Se retiró ${role} de ${target}.`);
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude retirar el rol.');
  }
}

// ==========================================
// BLOQUEAR CANAL
// ==========================================

async function commandLock(message) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageChannels
  )) return;

  try {
    await message.channel.permissionOverwrites.edit(
      message.guild.roles.everyone,
      { SendMessages: false }
    );

    return successMessage(message, 'Canal bloqueado.');
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude bloquear el canal.');
  }
}

// ==========================================
// DESBLOQUEAR CANAL
// ==========================================

async function commandUnlock(message) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageChannels
  )) return;

  try {
    await message.channel.permissionOverwrites.edit(
      message.guild.roles.everyone,
      { SendMessages: null }
    );

    return successMessage(message, 'Canal desbloqueado.');
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude desbloquear el canal.');
  }
}

// ==========================================
// SLOWMODE
// ==========================================

async function commandSlowmode(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageChannels
  )) return;

  const seconds = Number(args[0]);

  if (
    !Number.isInteger(seconds) ||
    seconds < 0 ||
    seconds > 21600
  ) {
    return errorMessage(
      message,
      'Indica segundos entre 0 y 21600.'
    );
  }

  try {
    await message.channel.setRateLimitPerUser(seconds);

    return successMessage(
      message,
      seconds === 0
        ? 'Slowmode desactivado.'
        : `Slowmode configurado en ${seconds} segundos.`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude cambiar el slowmode.');
  }
}

// ==========================================
// INFORMACIÓN DE USUARIO
// ==========================================

async function commandUserInfo(message) {
  const target = message.mentions.members.first() || message.member;
  const user = target.user;

  const embed = createEmbed(
    'Información del usuario',
    `**Usuario:** ${user.tag}\n` +
    `**ID:** ${user.id}\n` +
    `**Cuenta creada:** <t:${Math.floor(user.createdTimestamp / 1000)}:F>\n` +
    `**Entró al servidor:** <t:${Math.floor(target.joinedTimestamp / 1000)}:F>\n` +
    `**Roles:** ${target.roles.cache.size - 1}`
  ).setThumbnail(user.displayAvatarURL({ size: 1024 }));

  return message.reply({ embeds: [embed] });
}

// ==========================================
// INFORMACIÓN DEL SERVIDOR
// ==========================================

async function commandServerInfo(message) {
  const guild = message.guild;

  const embed = createEmbed(
    'Información del servidor',
    `**Nombre:** ${guild.name}\n` +
    `**ID:** ${guild.id}\n` +
    `**Miembros:** ${guild.memberCount}\n` +
    `**Canales:** ${guild.channels.cache.size}\n` +
    `**Roles:** ${guild.roles.cache.size}\n` +
    `**Creado:** <t:${Math.floor(guild.createdTimestamp / 1000)}:F>`
  );

  if (guild.iconURL()) {
    embed.setThumbnail(guild.iconURL({ size: 1024 }));
  }

  return message.reply({ embeds: [embed] });
}

// ==========================================
// AVATAR
// ==========================================

async function commandAvatar(message) {
  const target = message.mentions.users.first() || message.author;

  const embed = createEmbed(
    'Avatar',
    `Avatar de ${target.tag}`
  ).setImage(target.displayAvatarURL({ size: 1024 }));

  return message.reply({ embeds: [embed] });
}

// ==========================================
// PING
// ==========================================

async function commandPing(message) {
  return message.reply(
    `🏓 Pong!\nAPI: **${Math.round(message.client.ws.ping)} ms**`
  );
}

// ==========================================
// ENCUESTA
// ==========================================

async function commandPoll(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageMessages
  )) return;

  const question = args.join(' ');

  if (!question) {
    return errorMessage(message, 'Escribe una pregunta para la encuesta.');
  }

  const poll = await message.channel.send({
    embeds: [
      createEmbed('📊 Encuesta', question)
    ]
  });

  await poll.react('👍');
  await poll.react('👎');

  return successMessage(message, 'Encuesta publicada.');
}

// ==========================================
// RECORDATORIO
// ==========================================

async function commandReminder(message, args) {
  const duration = getDuration(args[0]);

  if (!duration || duration > 86400000) {
    return errorMessage(
      message,
      'Usa una duración válida de hasta 1 día. Ejemplo: -remind 10m estudiar.'
    );
  }

  const text = args.slice(1).join(' ');

  if (!text) {
    return errorMessage(message, 'Escribe qué quieres recordar.');
  }

  await successMessage(
    message,
    `Te recordaré: **${text}** en ${args[0]}.`
  );

  setTimeout(async () => {
    try {
      await message.author.send(
        `⏰ Recordatorio: ${text}`
      );
    } catch {
      await message.channel.send(
        `${message.author}, recordatorio: **${text}**`
      );
    }
  }, duration);
}

// ==========================================
// FIN PARTE 3/5
// ==========================================
// ==========================================
// BIUTER JR 1.6
// PARTE 4/5 - DIVERSIÓN Y GIFS
// ==========================================

// ==========================================
// COMANDOS DE DIVERSIÓN
// ==========================================

async function command8ball(message, args) {
  if (!args.length) {
    return errorMessage(message, 'Escribe una pregunta.');
  }

  const answers = [
    'Sí, definitivamente.',
    'Es muy probable.',
    'Puede ser.',
    'No estoy seguro.',
    'No parece probable.',
    'Definitivamente no.',
    'Pregunta más tarde.'
  ];

  const answer = answers[Math.floor(Math.random() * answers.length)];

  return message.reply({
    embeds: [
      createEmbed(
        '🎱 Bola mágica',
        `**Pregunta:** ${args.join(' ')}\n**Respuesta:** ${answer}`
      )
    ]
  });
}

async function commandDice(message, args) {
  const sides = args[0] === undefined ? 6 : Number(args[0]);

  if (!Number.isInteger(sides) || sides < 2 || sides > 1000) {
    return errorMessage(message, 'Usa un número de caras entre 2 y 1000.');
  }

  const result = Math.floor(Math.random() * sides) + 1;

  return message.reply(`🎲 Dado de ${sides} caras: **${result}**`);
}

async function commandCoin(message) {
  const result = Math.random() < 0.5 ? 'Cara' : 'Cruz';

  return message.reply(`🪙 La moneda cayó en **${result}**.`);
}

async function commandJoke(message) {
  const jokes = [
    '¿Qué hace una abeja en el gimnasio? ¡Zum-ba!',
    '¿Qué le dice un techo a otro? Techo de menos.',
    '¿Cuál es el colmo de un jardinero? Que lo dejen plantado.',
    '¿Por qué el libro de matemáticas estaba triste? Porque tenía muchos problemas.',
    '¿Qué hace una computadora cuando tiene frío? Cierra Windows.'
  ];

  return message.reply(
    jokes[Math.floor(Math.random() * jokes.length)]
  );
}

async function commandSay(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageMessages
  )) return;

  const text = args.join(' ');

  if (!text) {
    return errorMessage(message, 'Escribe el mensaje que quieres enviar.');
  }

  if (text.length > 1800) {
    return errorMessage(message, 'El mensaje es demasiado largo.');
  }

  await message.delete().catch(() => {});

  return message.channel.send({
    content: text,
    allowedMentions: { parse: [] }
  });
}

// ==========================================
// SISTEMA DE INTERACCIONES
// ==========================================

const interactionTypes = {
  kiss: {
    name: 'Beso',
    query: 'anime kiss',
    emoji: '💋'
  },

  abrazo: {
    name: 'Abrazo',
    query: 'anime hug',
    emoji: '🤗'
  },

  slap: {
    name: 'Bofetada',
    query: 'anime slap',
    emoji: '🖐️'
  },

  highfive: {
    name: 'Choca esos cinco',
    query: 'anime high five',
    emoji: '🙌'
  },

  pat: {
    name: 'Caricia en la cabeza',
    query: 'anime head pat',
    emoji: '✨'
  }
};

// ==========================================
// BUSCADOR DE GIFS GIPHY
// ==========================================

const lastGifByType = {};

async function getRandomGif(type) {
  const interaction = interactionTypes[type];

  if (!interaction) {
    console.error('Tipo de interacción desconocido:', type);
    return null;
  }

  if (!GIPHY_API_KEY) {
    console.error('Falta configurar GIPHY_API_KEY.');
    return null;
  }

  if (typeof fetch !== 'function') {
    console.error('Se necesita Node.js 18 o superior.');
    return null;
  }

  try {
    const url = new URL('https://api.giphy.com/v1/gifs/search');

    url.searchParams.set('api_key', GIPHY_API_KEY);
    url.searchParams.set('q', interaction.query);
    url.searchParams.set('limit', '50');
    url.searchParams.set('rating', 'g');
    url.searchParams.set('lang', 'en');

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      throw new Error(`GIPHY respondió HTTP ${response.status}`);
    }

    const result = await response.json();

    const gifs = (result.data || [])
      .map(gif => gif.images?.original?.url)
      .filter(url => {
        try {
          return new URL(url).protocol === 'https:';
        } catch {
          return false;
        }
      });

    if (!gifs.length) {
      throw new Error('GIPHY no devolvió GIFs.');
    }

    let available = gifs.filter(
      gif => gif !== lastGifByType[type]
    );

    if (!available.length) available = gifs;

    const selected =
      available[Math.floor(Math.random() * available.length)];

    lastGifByType[type] = selected;

    return selected;

  } catch (error) {
    console.error(`Error buscando GIF para ${type}:`, error);
    return null;
  }
}

// ==========================================
// FIN PARTE 4/5
// ==========================================
// ==========================================
// BIUTER JR 1.6
// PARTE 5/5 - COMANDOS Y ARRANQUE
// ==========================================

// ==========================================
// ESTADÍSTICAS DE INTERACCIONES
// ==========================================

const interactionStatsFile = path.join(
  dataFolder,
  'interaction-stats.json'
);

const interactionStats = loadJSON(interactionStatsFile);
const pendingRequests = new Map();

function saveInteractionStats() {
  saveJSON(interactionStatsFile, interactionStats);
}

function addInteraction(guildId, type, from, to) {
  if (!interactionStats[guildId]) {
    interactionStats[guildId] = {};
  }

  if (!interactionStats[guildId][type]) {
    interactionStats[guildId][type] = {};
  }

  const key = `${from}_${to}`;

  interactionStats[guildId][type][key] =
    (interactionStats[guildId][type][key] || 0) + 1;

  saveInteractionStats();
}

// ==========================================
// ENVIAR SOLICITUD DE INTERACCIÓN
// ==========================================

async function sendInteractionRequest(source, type, target) {
  const config = interactionTypes[type];

  if (!config || !target) return;

  const author = source.author || source.user;

  if (target.id === author.id) {
    const response = {
      content: 'No puedes enviarte una interacción a ti mismo.',
      ephemeral: true
    };

    if (source.isChatInputCommand?.()) {
      return source.reply(response);
    }

    return source.reply(response);
  }

  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

  const embed = createEmbed(
    `${config.emoji} Solicitud de ${config.name}`,
    `${author} quiere enviar una interacción a ${target}.\n\n` +
    `**${target.username || target.user.username}**, ¿aceptas?`
  );

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`interaction_accept_${id}`)
      .setLabel('Aceptar')
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId(`interaction_reject_${id}`)
      .setLabel('Rechazar')
      .setStyle(ButtonStyle.Danger)
  );

  const sent = await source.channel.send({
    content: `${target}`,
    embeds: [embed],
    components: [buttons],
    allowedMentions: {
      users: [target.id]
    }
  });

  pendingRequests.set(id, {
    type,
    authorId: author.id,
    targetId: target.id,
    guildId: source.guild.id,
    channelId: source.channel.id,
    messageId: sent.id,
    expires: Date.now() + 120000
  });

  setTimeout(() => {
    pendingRequests.delete(id);
  }, 120000);

  if (source.isChatInputCommand?.()) {
    return source.reply({
      content: 'Solicitud enviada.',
      ephemeral: true
    });
  }
}

// ==========================================
// BOTONES DE INTERACCIÓN
// ==========================================

async function handleInteractionButton(interaction) {
  const parts = interaction.customId.split('_');
  const action = parts[1];
  const id = parts.slice(2).join('_');

  const request = pendingRequests.get(id);

  if (!request) {
    return interaction.reply({
      content: 'Esta solicitud ya expiró.',
      ephemeral: true
    });
  }

  if (interaction.user.id !== request.targetId) {
    return interaction.reply({
      content: 'Esta solicitud no es para ti.',
      ephemeral: true
    });
  }

  if (Date.now() > request.expires) {
    pendingRequests.delete(id);

    return interaction.reply({
      content: 'Esta solicitud expiró.',
      ephemeral: true
    });
  }

  pendingRequests.delete(id);

  await interaction.deferUpdate();

  const originalEmbed = interaction.message.embeds[0];

  if (action === 'reject') {
    const rejected = EmbedBuilder.from(originalEmbed)
      .setDescription('La solicitud fue rechazada.');

    return interaction.editReply({
      embeds: [rejected],
      components: []
    });
  }

  if (action === 'accept') {
    const gif = await getRandomGif(request.type);

    const config = interactionTypes[request.type];

    if (!gif) {
      const failed = EmbedBuilder.from(originalEmbed)
        .setDescription(
          'La solicitud fue aceptada, pero no pude cargar el GIF. Revisa la conexión con GIPHY.'
        );

      return interaction.editReply({
        embeds: [failed],
        components: []
      });
    }

    addInteraction(
      request.guildId,
      request.type,
      request.authorId,
      request.targetId
    );

    const accepted = createEmbed(
      `${config.emoji} ${config.name}`,
      `<@${request.authorId}> y <@${request.targetId}>`
    ).setImage(gif);

    return interaction.editReply({
      embeds: [accepted],
      components: []
    });
  }
}

// ==========================================
// COMANDOS PREFIX
// ==========================================

const prefixCommands = {
  warn: commandWarn,
  warnings: commandWarnings,
  clearwarnings: commandClearWarnings,
  kick: commandKick,
  ban: commandBan,
  timeout: commandTimeout,
  untimeout: commandUntimeout,
  unban: commandUnban,

  clear: commandClear,
  roleadd: commandRoleAdd,
  roleremove: commandRoleRemove,
  lock: commandLock,
  unlock: commandUnlock,
  slowmode: commandSlowmode,

  userinfo: commandUserInfo,
  serverinfo: commandServerInfo,
  avatar: commandAvatar,
  ping: commandPing,

  '8ball': command8ball,
  dice: commandDice,
  coin: commandCoin,
  joke: commandJoke,
  say: commandSay,
  poll: commandPoll,
  remind: commandReminder
};

// ==========================================
// ALIASES DE INTERACCIONES
// ==========================================

const interactionAliases = {
  kiss: 'kiss',
  beso: 'kiss',
  abrazo: 'abrazo',
  slap: 'slap',
  bofetada: 'slap',
  highfive: 'highfive',
  pat: 'pat'
};

// ==========================================
// AYUDA
// ==========================================

async function commandHelp(message) {
  const embed = createEmbed(
    'Biuter JR 1.6 - Comandos',
    '**Moderación**\n' +
    '`warn`, `warnings`, `clearwarnings`, `kick`, `ban`, `unban`, `timeout`, `untimeout`, `clear`\n\n' +
    '**Administración**\n' +
    '`roleadd`, `roleremove`, `lock`, `unlock`, `slowmode`, `poll`\n\n' +
    '**Información**\n' +
    '`userinfo`, `serverinfo`, `avatar`, `ping`\n\n' +
    '**Diversión**\n' +
    '`8ball`, `dice`, `coin`, `joke`, `say`, `remind`\n\n' +
    '**Interacciones**\n' +
    '`kiss`, `beso`, `abrazo`, `slap`, `bofetada`, `highfive`, `pat`\n\n' +
    '**Prefijos:** `-` y `?`'
  );

  return message.reply({ embeds: [embed] });
}

// ==========================================
// EVENTO DE MENSAJES
// ==========================================

client.on('messageCreate', async message => {
  try {
    if (message.author.bot || !message.guild) return;

    const prefix = PREFIXES.find(p =>
      message.content.startsWith(p)
    );

    if (!prefix) return;

    const args = message.content
      .slice(prefix.length)
      .trim()
      .split(/\s+/);

    const command = args.shift()?.toLowerCase();

    if (!command) return;

    if (command === 'help' || command === 'ayuda') {
      return commandHelp(message);
    }

    if (interactionAliases[command]) {
      const target = message.mentions.members.first();

      if (!target) {
        return errorMessage(
          message,
          `Uso: ${prefix}${command} @usuario`
        );
      }

      return sendInteractionRequest(
        message,
        interactionAliases[command],
        target
      );
    }

    const execute = prefixCommands[command];

    if (execute) {
      return await execute(message, args);
    }

  } catch (error) {
    console.error('Error en comando prefix:', error);

    await message.reply(
      'Ocurrió un error al ejecutar el comando.'
    ).catch(() => {});
  }
});

// ==========================================
// COMANDOS SLASH
// ==========================================

const slashCommands = [
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Mostrar los comandos'),

  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Ver la latencia del bot'),

  ...Object.keys(interactionTypes).map(type =>
    new SlashCommandBuilder()
      .setName(type)
      .setDescription(`Enviar una solicitud de ${interactionTypes[type].name}`)
      .addUserOption(option =>
        option
          .setName('usuario')
          .setDescription('Usuario destinatario')
          .setRequired(true)
      )
  )
];

// ==========================================
// EVENTO SLASH
// ==========================================

client.on('interactionCreate', async interaction => {
  try {
    if (interaction.isButton()) {
      return await handleInteractionButton(interaction);
    }

    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'help') {
      const embed = createEmbed(
        'Biuter JR 1.6',
        'Prefijos disponibles: `-` y `?`.\n' +
        'También puedes usar los comandos slash de interacciones.'
      );

      return interaction.reply({ embeds: [embed] });
    }

    if (interaction.commandName === 'ping') {
      return interaction.reply(
        `🏓 Pong! ${Math.round(client.ws.ping)} ms`
      );
    }

    if (interactionTypes[interaction.commandName]) {
      const target = interaction.options.getMember('usuario');

      if (!target) {
        return interaction.reply({
          content: 'No encontré al usuario en el servidor.',
          ephemeral: true
        });
      }

      return await sendInteractionRequest(
        interaction,
        interaction.commandName,
        target
      );
    }

  } catch (error) {
    console.error('Error en slash:', error);

    if (interaction.isRepliable() &&
        !interaction.replied &&
        !interaction.deferred) {
      await interaction.reply({
        content: 'Ocurrió un error al ejecutar el comando.',
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// ==========================================
// REGISTRO DE COMANDOS
// ==========================================

async function registerSlashCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);

  await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    {
      body: slashCommands.map(command => command.toJSON())
    }
  );

  console.log('Comandos slash registrados.');
}

// ==========================================
// ARRANQUE
// ==========================================

client.once('ready', async () => {
  console.log(`Biuter JR 1.6 conectado como ${client.user.tag}`);

  client.user.setActivity('Biuter JR 1.6', {
    type: ActivityType.Playing
  });

  try {
    await registerSlashCommands();
  } catch (error) {
    console.error('Error registrando slash:', error);
  }
});

client.login(TOKEN);

// ==========================================
// FIN BIUTER JR 1.6
// ==========================================      