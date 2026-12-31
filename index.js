// ==========================================
// BIUTER JR 1.5
// PARTE 1/6 - CONFIGURACIÓN Y MODERACIÓN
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

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const PREFIX = '-';

if (!TOKEN) {
  throw new Error('Falta configurar DISCORD_TOKEN.');
}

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
// ARCHIVOS
// ==========================================

const dataFolder = path.join(__dirname, 'data');

if (!fs.existsSync(dataFolder)) {
  fs.mkdirSync(dataFolder, { recursive: true });
}

const warningsFile = path.join(dataFolder, 'warnings.json');

function loadWarnings() {
  try {
    if (!fs.existsSync(warningsFile)) {
      fs.writeFileSync(warningsFile, '{}');
    }

    return JSON.parse(fs.readFileSync(warningsFile, 'utf8'));
  } catch (error) {
    console.error('Error cargando advertencias:', error);
    return {};
  }
}

let warnings = loadWarnings();

function saveWarnings() {
  fs.writeFileSync(
    warningsFile,
    JSON.stringify(warnings, null, 2)
  );
}

// ==========================================
// EMBEDS
// ==========================================

function createEmbed(title, description, color = 0x5865F2) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

async function errorMessage(message, description) {
  return message.reply({
    embeds: [
      createEmbed('❌ Error', description, 0xED4245)
    ]
  });
}

async function successMessage(message, description) {
  return message.reply({
    embeds: [
      createEmbed('✅ Correcto', description, 0x57F287)
    ]
  });
}

// ==========================================
// COMPROBAR PERMISOS
// ==========================================

async function checkModeration(message, permission) {
  if (!message.guild) return false;

  if (!message.member.permissions.has(permission)) {
    await errorMessage(message, 'No tienes permiso para realizar esta acción.');
    return false;
  }

  const botMember = message.guild.members.me;

  if (!botMember.permissions.has(permission)) {
    await errorMessage(message, 'No tengo los permisos necesarios.');
    return false;
  }

  return true;
}

function canModerateTarget(message, target) {
  if (!target) return false;

  if (target.id === message.author.id) return false;

  if (target.id === message.guild.ownerId) return false;

  const botMember = message.guild.members.me;

  if (
    target.roles.highest.position >=
    botMember.roles.highest.position
  ) return false;

  if (
    message.author.id !== message.guild.ownerId &&
    target.roles.highest.position >=
    message.member.roles.highest.position
  ) return false;

  return true;
}

// ==========================================
// ARGUMENTOS
// ==========================================

function getReason(args, start = 1) {
  return args.slice(start).join(' ') || 'Sin razón especificada';
}

function getDuration(input) {
  const match = input?.match(/^(\d+)(s|m|h|d)$/i);

  if (!match) return null;

  const amount = Number(match[1]);

  const units = {
    s: 1000,
    m: 60000,
    h: 3600000,
    d: 86400000
  };

  const duration = amount * units[match[2].toLowerCase()];

  if (duration < 1000 || duration > 28 * 86400000) {
    return null;
  }

  return duration;
}

// ==========================================
// WARN
// ==========================================

async function commandWarn(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target || !canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes moderar a ese usuario.');
  }

  const reason = getReason(args, 1);
  const guildId = message.guild.id;

  warnings[guildId] ??= {};
  warnings[guildId][target.id] ??= [];

  warnings[guildId][target.id].push({
    reason,
    moderator: message.author.id,
    date: new Date().toISOString()
  });

  saveWarnings();

  await successMessage(
    message,
    `Se ha advertido a ${target.user.tag}.\n**Razón:** ${reason}`
  );

  await target.send({
    embeds: [
      createEmbed(
        '⚠️ Advertencia',
        `Has recibido una advertencia en **${message.guild.name}**.\n**Razón:** ${reason}`,
        0xFEE75C
      )
    ]
  }).catch(() => {});
}

// ==========================================
// WARNINGS
// ==========================================

async function commandWarnings(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona a un usuario.');
  }

  const list =
    warnings[message.guild.id]?.[target.id] || [];

  const description = list.length
    ? list.map((w, i) =>
        `**${i + 1}.** ${w.reason}\nModerador: <@${w.moderator}>`
      ).join('\n\n')
    : 'Este usuario no tiene advertencias.';

  return message.reply({
    embeds: [
      createEmbed(
        `Advertencias de ${target.user.tag}`,
        description
      )
    ]
  });
}

// ==========================================
// CLEARWARNINGS
// ==========================================

async function commandClearWarnings(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target) {
    return errorMessage(message, 'Menciona a un usuario.');
  }

  if (warnings[message.guild.id]) {
    delete warnings[message.guild.id][target.id];
  }

  saveWarnings();

  return successMessage(
    message,
    `Se eliminaron las advertencias de ${target.user.tag}.`
  );
}

// ==========================================
// KICK
// ==========================================

async function commandKick(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.KickMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target || !canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes expulsar a ese usuario.');
  }

  const reason = getReason(args, 1);

  try {
    await target.kick(reason);

    return successMessage(
      message,
      `**${target.user.tag}** fue expulsado.\n**Razón:** ${reason}`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude expulsar a ese usuario.');
  }
}

// ==========================================
// BAN
// ==========================================

async function commandBan(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.BanMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target || !canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes banear a ese usuario.');
  }

  const reason = getReason(args, 1);

  try {
    await target.ban({ reason });

    return successMessage(
      message,
      `**${target.user.tag}** fue baneado.\n**Razón:** ${reason}`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude banear a ese usuario.');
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

  if (!target || !canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes aplicar timeout a ese usuario.');
  }

  const duration = getDuration(args[2]);

  if (!duration) {
    return errorMessage(
      message,
      'Uso correcto: -timeout @usuario 10m razón'
    );
  }

  const reason = getReason(args, 3);

  try {
    await target.timeout(duration, reason);

    return successMessage(
      message,
      `Timeout aplicado a **${target.user.tag}**.\nDuración: ${args[2]}\nRazón: ${reason}`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude aplicar el timeout.');
  }
}

// ==========================================
// UNTIMEOUT
// ==========================================

async function commandUntimeout(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ModerateMembers
  )) return;

  const target = message.mentions.members.first();

  if (!target || !canModerateTarget(message, target)) {
    return errorMessage(message, 'No puedes quitar el timeout a ese usuario.');
  }

  try {
    await target.timeout(null);

    return successMessage(
      message,
      `Se quitó el timeout de **${target.user.tag}**.`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude quitar el timeout.');
  }
}

// ==========================================
// UNBAN
// ==========================================

async function commandUnban(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.BanMembers
  )) return;

  const userId = args[1];

  if (!userId || !/^\d{17,20}$/.test(userId)) {
    return errorMessage(
      message,
      'Uso correcto: -unban ID razón'
    );
  }

  try {
    await message.guild.members.unban(
      userId,
      getReason(args, 2)
    );

    return successMessage(
      message,
      `Se retiró el ban del usuario con ID **${userId}**.`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude quitar el ban. Verifica el ID.');
  }
}
// ==========================================
// GESTIÓN DE ROLES
// ==========================================

async function commandRoleAdd(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageRoles
  )) return;

  const target = message.mentions.members.first();
  const role = message.mentions.roles.first();

  if (!target || !role) {
    return errorMessage(
      message,
      'Uso: -roleadd @usuario @rol'
    );
  }

  if (
    role.position >= message.guild.members.me.roles.highest.position ||
    role.position >= message.member.roles.highest.position
  ) {
    return errorMessage(
      message,
      'No puedes gestionar ese rol por su posición.'
    );
  }

  try {
    await target.roles.add(role);

    return successMessage(
      message,
      `Se añadió ${role} a ${target}.`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude añadir el rol.');
  }
}

async function commandRoleRemove(message, args) {
  if (!await checkModeration(
    message,
    PermissionsBitField.Flags.ManageRoles
  )) return;

  const target = message.mentions.members.first();
  const role = message.mentions.roles.first();

  if (!target || !role) {
    return errorMessage(
      message,
      'Uso: -roleremove @usuario @rol'
    );
  }

  if (
    role.position >= message.guild.members.me.roles.highest.position ||
    role.position >= message.member.roles.highest.position
  ) {
    return errorMessage(
      message,
      'No puedes gestionar ese rol por su posición.'
    );
  }

  try {
    await target.roles.remove(role);

    return successMessage(
      message,
      `Se quitó ${role} de ${target}.`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude quitar el rol.');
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

  const amount = Number(args[1]);

  if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
    return errorMessage(
      message,
      'Uso: -clear 1-100'
    );
  }

  try {
    const deleted = await message.channel.bulkDelete(
      amount,
      true
    );

    const reply = await message.channel.send({
      embeds: [
        createEmbed(
          '🧹 Mensajes eliminados',
          `Se eliminaron **${deleted.size}** mensajes.`
        )
      ]
    });

    setTimeout(() => {
      reply.delete().catch(() => {});
    }, 5000);
  } catch (error) {
    console.error(error);
    return errorMessage(
      message,
      'No pude eliminar los mensajes.'
    );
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

    return successMessage(
      message,
      'Este canal ha sido bloqueado.'
    );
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

    return successMessage(
      message,
      'Este canal ha sido desbloqueado.'
    );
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

  const seconds = Number(args[1]);

  if (
    !Number.isInteger(seconds) ||
    seconds < 0 ||
    seconds > 21600
  ) {
    return errorMessage(
      message,
      'Uso: -slowmode 0-21600'
    );
  }

  try {
    await message.channel.setRateLimitPerUser(seconds);

    return successMessage(
      message,
      `Slowmode configurado en **${seconds} segundos**.`
    );
  } catch (error) {
    console.error(error);
    return errorMessage(message, 'No pude configurar el slowmode.');
  }
}

// ==========================================
// INFORMACIÓN DE USUARIO
// ==========================================

async function commandUserInfo(message) {
  const target =
    message.mentions.members.first() ||
    message.member;

  const embed = createEmbed(
    '👤 Información del usuario',
    `**Usuario:** ${target.user.tag}\n` +
    `**ID:** ${target.id}\n` +
    `**Cuenta creada:** <t:${Math.floor(target.user.createdTimestamp / 1000)}:F>\n` +
    `**Entró al servidor:** <t:${Math.floor(target.joinedTimestamp / 1000)}:F>\n` +
    `**Apodo:** ${target.nickname || 'Ninguno'}`
  );

  embed.setThumbnail(target.user.displayAvatarURL());

  return message.reply({ embeds: [embed] });
}

// ==========================================
// INFORMACIÓN DEL SERVIDOR
// ==========================================

async function commandServerInfo(message) {
  const guild = message.guild;

  const embed = createEmbed(
    '🏠 Información del servidor',
    `**Nombre:** ${guild.name}\n` +
    `**ID:** ${guild.id}\n` +
    `**Miembros:** ${guild.memberCount}\n` +
    `**Canales:** ${guild.channels.cache.size}\n` +
    `**Roles:** ${guild.roles.cache.size}\n` +
    `**Creado:** <t:${Math.floor(guild.createdTimestamp / 1000)}:F>`
  );

  if (guild.iconURL()) {
    embed.setThumbnail(guild.iconURL());
  }

  return message.reply({ embeds: [embed] });
}

// ==========================================
// AVATAR
// ==========================================

async function commandAvatar(message) {
  const target =
    message.mentions.users.first() ||
    message.author;

  const avatar = target.displayAvatarURL({
    size: 1024
  });

  const embed = createEmbed(
    '🖼️ Avatar',
    `Avatar de ${target}`
  );

  embed.setImage(avatar);

  return message.reply({ embeds: [embed] });
}

// ==========================================
// PING
// ==========================================

async function commandPing(message) {
  const sent = await message.reply('Calculando ping...');

  const latency =
    sent.createdTimestamp - message.createdTimestamp;

  return sent.edit(
    `🏓 Pong!\nLatencia: **${latency}ms**\nAPI: **${Math.round(client.ws.ping)}ms**`
  );
}

// ==========================================
// 8BALL
// ==========================================

async function command8ball(message, args) {
  if (!args.length) {
    return errorMessage(
      message,
      'Haz una pregunta. Ejemplo: -8ball ¿Ganaremos?'
    );
  }

  const answers = [
    'Sí, definitivamente.',
    'Es muy probable.',
    'Todo apunta a que sí.',
    'Puede ser.',
    'No estoy seguro.',
    'Mejor pregunta después.',
    'No parece probable.',
    'Definitivamente no.'
  ];

  const answer = answers[
    Math.floor(Math.random() * answers.length)
  ];

  return message.reply({
    embeds: [
      createEmbed(
        '🎱 Bola mágica',
        `**Pregunta:** ${args.join(' ')}\n**Respuesta:** ${answer}`
      )
    ]
  });
}

// ==========================================
// DADO
// ==========================================

async function commandDice(message, args) {
  const sides = Number(args[1] || 6);

  if (
    !Number.isInteger(sides) ||
    sides < 2 ||
    sides > 100
  ) {
    return errorMessage(
      message,
      'Uso: -dice 2-100'
    );
  }

  const result = Math.floor(Math.random() * sides) + 1;

  return message.reply(
    `🎲 Salió **${result}** de ${sides}.`
  );
}

// ==========================================
// MONEDA
// ==========================================

async function commandCoin(message) {
  const result = Math.random() < 0.5
    ? 'Cara'
    : 'Cruz';

  return message.reply(`🪙 Salió **${result}**.`);
}

// ==========================================
// CHISTE
// ==========================================

async function commandJoke(message) {
  const jokes = [
    '¿Qué hace una abeja en el gimnasio? ¡Zum-ba!',
    '¿Qué le dice un techo a otro? Techo de menos.',
    '¿Cuál es el colmo de un jardinero? Que siempre lo dejen plantado.',
    '¿Qué hace una computadora en el mar? Navega por internet.',
    '¿Qué le dijo un cero a un ocho? Bonito cinturón.'
  ];

  return message.reply(
    jokes[Math.floor(Math.random() * jokes.length)]
  );
}

// ==========================================
// SAY
// ==========================================

async function commandSay(message, args) {
  if (!args.length) {
    return errorMessage(
      message,
      'Escribe algo para que el bot lo diga.'
    );
  }

  await message.delete().catch(() => {});

  return message.channel.send({
    content: args.join(' ').slice(0, 2000),
    allowedMentions: { parse: [] }
  });
}
// ==========================================
// BIUTER JR 1.5
// PARTE 3/6 - SISTEMA DE INTERACCIONES
// ==========================================

const interactionTypes = {
  kiss: {
    name: 'Beso',
    emoji: '💋',
    color: 0xFF69B4
  },
  abrazo: {
    name: 'Abrazo',
    emoji: '🤗',
    color: 0xFEE75C
  },
  slap: {
    name: 'Bofetada',
    emoji: '🖐️',
    color: 0xED4245
  },
  highfive: {
    name: 'Choca esos cinco',
    emoji: '🙌',
    color: 0x57F287
  },
  pat: {
    name: 'Caricia en la cabeza',
    emoji: '✨',
    color: 0x5865F2
  }
};

const pendingRequests = new Map();
const interactionStats = loadJSON(
  path.join(dataFolder, 'interaction-stats.json')
);

const interactionStatsFile =
  path.join(dataFolder, 'interaction-stats.json');

const interactionTimeout = 120000;

function saveInteractionStats() {
  saveJSON(interactionStatsFile, interactionStats);
}

function saveJSON(file, data) {
  fs.writeFileSync(
    file,
    JSON.stringify(data, null, 2)
  );
}

function createRequestId() {
  return `${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function getInteractionKey(guildId, type, user1, user2) {
  return [
    guildId,
    type,
    ...[user1, user2].sort()
  ].join('_');
}

function addInteraction(guildId, type, user1, user2) {
  const key = getInteractionKey(
    guildId,
    type,
    user1,
    user2
  );

  interactionStats[key] =
    (interactionStats[key] || 0) + 1;

  saveInteractionStats();

  return interactionStats[key];
}

function getInteractionCount(guildId, type, user1, user2) {
  const key = getInteractionKey(
    guildId,
    type,
    user1,
    user2
  );

  return interactionStats[key] || 0;
}

// ==========================================
// SOLICITAR INTERACCIÓN
// ==========================================

async function sendInteractionRequest(source, type, target) {
  const info = interactionTypes[type];

  if (!info) return;

  if (!target) {
    const reply = {
      content: '❌ Debes mencionar a alguien.',
      ephemeral: true
    };

    if (source.reply) {
      return source.reply(reply);
    }

    return;
  }

  if (target.id === source.user?.id ||
      target.id === source.author?.id) {
    const reply = {
      content: '❌ No puedes enviarte una interacción a ti mismo.',
      ephemeral: true
    };

    if (source.reply) {
      return source.reply(reply);
    }

    return;
  }

  const guild = source.guild;
  const channel = source.channel;
  const sender = source.user || source.author;

  if (!guild || !channel || !sender) return;

  const requestId = createRequestId();

  const embed = new EmbedBuilder()
    .setColor(info.color)
    .setTitle(`${info.emoji} Solicitud de ${info.name}`)
    .setDescription(
      `${sender} quiere hacerte: **${info.name}**.\n\n` +
      `${target}, ¿aceptas esta interacción?`
    )
    .setFooter({
      text: 'La solicitud expira en 2 minutos.'
    })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`accept_${requestId}`)
      .setLabel('Aceptar')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`reject_${requestId}`)
      .setLabel('Rechazar')
      .setStyle(ButtonStyle.Danger)
  );

  const sent = await channel.send({
    embeds: [embed],
    components: [row]
  });

  const timer = setTimeout(async () => {
    const request = pendingRequests.get(requestId);

    if (!request) return;

    pendingRequests.delete(requestId);

    await sent.edit({
      embeds: [
        createEmbed(
          '⌛ Solicitud expirada',
          'La solicitud ya no puede aceptarse.'
        )
      ],
      components: []
    }).catch(() => {});
  }, interactionTimeout);

  pendingRequests.set(requestId, {
    type,
    senderId: sender.id,
    targetId: target.id,
    guildId: guild.id,
    messageId: sent.id,
    timer
  });

  if (source.isChatInputCommand?.()) {
    await source.reply({
      content: `Solicitud enviada a ${target}.`,
      ephemeral: true
    });
  }
}

// ==========================================
// BOTONES DE ACEPTAR Y RECHAZAR
// ==========================================

async function handleInteractionButton(interaction) {
  const customId = interaction.customId;

  if (
    !customId.startsWith('accept_') &&
    !customId.startsWith('reject_')
  ) return false;

  const accepted = customId.startsWith('accept_');
  const requestId = customId.slice(7);

  const request = pendingRequests.get(requestId);

  if (!request) {
    await interaction.reply({
      content: '⌛ Esta solicitud ya expiró.',
      ephemeral: true
    });
    return true;
  }

  if (interaction.user.id !== request.targetId) {
    await interaction.reply({
      content: '❌ Esta solicitud no es para ti.',
      ephemeral: true
    });
    return true;
  }

  clearTimeout(request.timer);
  pendingRequests.delete(requestId);

  if (!accepted) {
    await interaction.update({
      embeds: [
        createEmbed(
          '❌ Solicitud rechazada',
          `<@${request.targetId}> rechazó la solicitud.`
        )
      ],
      components: []
    });

    return true;
  }

  await interaction.deferUpdate();

  const gifUrl = await getRandomGif(request.type);

  const info = interactionTypes[request.type];

  const total = addInteraction(
    request.guildId,
    request.type,
    request.senderId,
    request.targetId
  );

  const resultEmbed = new EmbedBuilder()
    .setColor(info.color)
    .setTitle(`${info.emoji} ¡Interacción aceptada!`)
    .setDescription(
      `<@${request.senderId}> y <@${request.targetId}>.\n\n` +
      `**Interacción:** ${info.name}\n` +
      `**Total entre ambos:** ${total}`
    )
    .setTimestamp();

  if (gifUrl) {
    resultEmbed.setImage(gifUrl);
  }

  await interaction.editReply({
    embeds: [resultEmbed],
    components: []
  });

  return true;
}

// ==========================================
// ESTADÍSTICAS DE INTERACCIONES
// ==========================================

function createInteractionStatsEmbed(guildId, user1, user2) {
  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle('📊 Estadísticas de interacciones')
    .setDescription(
      `Estadísticas entre <@${user1}> y <@${user2}>.`
    );

  for (const [type, info] of Object.entries(interactionTypes)) {
    const count = getInteractionCount(
      guildId,
      type,
      user1,
      user2
    );

    embed.addFields({
      name: `${info.emoji} ${info.name}`,
      value: `${count}`,
      inline: true
    });
  }

  return embed;
}

async function commandInteractionStats(message) {
  const target = message.mentions.users.first();

  if (!target) {
    return errorMessage(
      message,
      'Menciona a alguien para consultar las estadísticas.'
    );
  }

  return message.reply({
    embeds: [
      createInteractionStatsEmbed(
        message.guild.id,
        message.author.id,
        target.id
      )
    ]
  });
}

// ==========================================
// FIN PARTE 3
// ===============================
// ==========================================
// BIUTER JR 1.5
// PARTE 4/6 - SISTEMA DE GIFS
// ==========================================

const GIPHY_API_KEY = process.env.GIPHY_API_KEY || '';

const gifSearches = {
  kiss: ['anime kiss gif', 'cute kiss anime'],
  abrazo: ['anime hug gif', 'cute anime hug'],
  slap: ['anime slap gif', 'funny anime slap'],
  highfive: ['anime high five gif', 'anime highfive'],
  pat: ['anime headpat gif', 'cute anime pat']
};

// GIFS DE RESPALDO
const fallbackGifs = {
  kiss: [
    'https://media.tenor.com/4Jv7Q3xX0gAAAAAC/anime-kiss.gif',
    'https://media.tenor.com/2roX3uxz_68AAAAC/anime-kiss.gif'
  ],
  abrazo: [
    'https://media.tenor.com/6Z8k4b0AAAAAAAAC/anime-hug.gif',
    'https://media.tenor.com/3Q5J8b0AAAAAAAAC/anime-hug.gif'
  ],
  slap: [
    'https://media.tenor.com/8X9q0b0AAAAAAAAC/anime-slap.gif'
  ],
  highfive: [
    'https://media.tenor.com/5Y8b0b0AAAAAAAAC/anime-high-five.gif'
  ],
  pat: [
    'https://media.tenor.com/7X8b0b0AAAAAAAAC/anime-headpat.gif'
  ]
};

const lastGifByType = {};

async function getRandomGif(type) {
  try {
    const searches = gifSearches[type];

    if (!searches) {
      console.error('Tipo de GIF desconocido:', type);
      return null;
    }

    // BUSCAR EN GIPHY
    if (GIPHY_API_KEY && typeof fetch === 'function') {
      const query = searches[
        Math.floor(Math.random() * searches.length)
      ];

      const url = new URL(
        'https://api.giphy.com/v1/gifs/search'
      );

      url.searchParams.set('api_key', GIPHY_API_KEY);
      url.searchParams.set('q', query);
      url.searchParams.set('limit', '50');
      url.searchParams.set('rating', 'pg');
      url.searchParams.set('lang', 'en');

      const response = await fetch(url.toString());

      if (response.ok) {
        const result = await response.json();

        const gifs = (result.data || [])
          .map(gif => gif.images?.original?.url)
          .filter(Boolean);

        if (gifs.length > 0) {
          let available = gifs.filter(
            gif => gif !== lastGifByType[type]
          );

          if (available.length === 0) {
            available = gifs;
          }

          const selected =
            available[Math.floor(Math.random() * available.length)];

          lastGifByType[type] = selected;
          return selected;
        }
      }
    }
  } catch (error) {
    console.error('Error obteniendo GIF de GIPHY:', error);
  }

  // USAR RESPALDO SI GIPHY FALLA
  const backups = fallbackGifs[type] || [];

  if (backups.length > 0) {
    const available = backups.filter(
      gif => gif !== lastGifByType[type]
    );

    const selectedList =
      available.length > 0 ? available : backups;

    const selected =
      selectedList[Math.floor(Math.random() * selectedList.length)];

    lastGifByType[type] = selected;
    return selected;
  }

  return null;
}
// ==========================================
// BIUTER JR 1.5
// PARTE 5/6 - COMANDOS CON PREFIJO
// ==========================================

// ==========================================
// CARGA DE DATOS
// ==========================================

function loadJSON(file) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '{}');
    }

    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error('Error cargando JSON:', error);
    return {};
  }
}

// ==========================================
// LISTA DE COMANDOS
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

  roleadd: commandRoleAdd,
  roleremove: commandRoleRemove,
  clear: commandClear,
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
  say: commandSay
};

// ==========================================
// COMANDOS DE INTERACCIÓN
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
  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle('📚 Biuter JR | Ayuda')
    .setDescription('Lista de comandos disponibles.')
    .addFields(
      {
        name: '🛡️ Moderación',
        value:
          '`-warn` `-warnings` `-clearwarnings`\n' +
          '`-kick` `-ban` `-unban`\n' +
          '`-timeout` `-untimeout`'
      },
      {
        name: '⚙️ Administración',
        value:
          '`-roleadd` `-roleremove`\n' +
          '`-clear` `-lock` `-unlock` `-slowmode`'
      },
      {
        name: '🔎 Información',
        value:
          '`-userinfo` `-serverinfo`\n' +
          '`-avatar` `-ping`'
      },
      {
        name: '🎮 Diversión',
        value:
          '`-8ball` `-dice` `-coin`\n' +
          '`-joke` `-say`'
      },
      {
        name: '💞 Interacciones',
        value:
          '`-kiss @usuario`\n' +
          '`-abrazo @usuario`\n' +
          '`-slap @usuario`\n' +
          '`-highfive @usuario`\n' +
          '`-pat @usuario`\n' +
          '`-interacciones @usuario`'
      }
    )
    .setFooter({
      text: 'Biuter JR 1.5'
    });

  return message.reply({ embeds: [embed] });
}

// ==========================================
// EVENTO DE MENSAJES
// ==========================================

client.on('messageCreate', async message => {
  if (message.author.bot || !message.guild) return;

  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content
    .slice(PREFIX.length)
    .trim()
    .split(/\s+/);

  const command = args.shift()?.toLowerCase();

  if (!command) return;

  try {
    if (command === 'help' || command === 'ayuda') {
      return commandHelp(message);
    }

    if (command === 'interacciones') {
      return commandInteractionStats(message);
    }

    if (interactionAliases[command]) {
      const target = message.mentions.members.first();

      return sendInteractionRequest(
        message,
        interactionAliases[command],
        target
      );
    }

    const handler = prefixCommands[command];

    if (handler) {
      return await handler(message, args);
    }
  } catch (error) {
    console.error(`Error en comando ${command}:`, error);

    if (!message.replied) {
      await errorMessage(
        message,
        'Ocurrió un error al ejecutar el comando.'
      ).catch(() => {});
    }
  }
});

// ==========================================
// FIN PARTE 5
// ==========================================
// ==========================================
// BIUTER JR 1.5
// PARTE 6/6 - SLASH COMMANDS Y ARRANQUE
// ==========================================

const slashCommands = [
  new SlashCommandBuilder().setName('help').setDescription('Ver todos los comandos'),

  new SlashCommandBuilder().setName('ping').setDescription('Ver latencia'),
  new SlashCommandBuilder().setName('joke').setDescription('Contar un chiste'),
  new SlashCommandBuilder().setName('coin').setDescription('Lanzar una moneda'),
  new SlashCommandBuilder().setName('dice').setDescription('Lanzar un dado'),

  new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Preguntar a la bola mágica')
    .addStringOption(o => o.setName('pregunta').setDescription('Tu pregunta').setRequired(true)),

  new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Ver un avatar')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario')),

  new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Información de usuario')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario')),

  new SlashCommandBuilder().setName('serverinfo').setDescription('Información del servidor'),

  new SlashCommandBuilder()
    .setName('kiss')
    .setDescription('Enviar una solicitud de beso')
    .addUserOption(o => o.setName('usuario').setDescription('Destinatario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('abrazo')
    .setDescription('Enviar una solicitud de abrazo')
    .addUserOption(o => o.setName('usuario').setDescription('Destinatario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('slap')
    .setDescription('Enviar una solicitud de bofetada')
    .addUserOption(o => o.setName('usuario').setDescription('Destinatario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('highfive')
    .setDescription('Enviar una solicitud de choca esos cinco')
    .addUserOption(o => o.setName('usuario').setDescription('Destinatario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('pat')
    .setDescription('Enviar una solicitud de caricia en la cabeza')
    .addUserOption(o => o.setName('usuario').setDescription('Destinatario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('interacciones')
    .setDescription('Ver estadísticas de interacciones')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Advertir a un usuario')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addStringOption(o => o.setName('razon').setDescription('Razón')),

  new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Consultar advertencias')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('clearwarnings')
    .setDescription('Eliminar advertencias')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsar usuario')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addStringOption(o => o.setName('razon').setDescription('Razón')),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Banear usuario')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addStringOption(o => o.setName('razon').setDescription('Razón')),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Aplicar timeout')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addStringOption(o => o.setName('duracion').setDescription('Ejemplo: 10m').setRequired(true))
    .addStringOption(o => o.setName('razon').setDescription('Razón')),

  new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('Quitar timeout')
    .addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Quitar un ban')
    .addStringOption(o => o.setName('id').setDescription('ID del usuario').setRequired(true))
    .addStringOption(o => o.setName('razon').setDescription('Razón')),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Eliminar mensajes')
    .addIntegerOption(o => o.setName('cantidad').setDescription('Entre 1 y 100').setRequired(true).setMinValue(1).setMaxValue(100)),

  new SlashCommandBuilder().setName('lock').setDescription('Bloquear canal'),
  new SlashCommandBuilder().setName('unlock').setDescription('Desbloquear canal'),

  new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Configurar slowmode')
    .addIntegerOption(o => o.setName('segundos').setDescription('Entre 0 y 21600').setRequired(true).setMinValue(0).setMaxValue(21600))
];

// ==========================================
// REGISTRAR COMANDOS
// ==========================================

async function registerSlashCommands() {
  if (!CLIENT_ID) {
    console.error('Falta configurar CLIENT_ID.');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(TOKEN);

  await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    { body: slashCommands.map(command => command.toJSON()) }
  );

  console.log('Comandos slash registrados.');
}

// ==========================================
// RESPUESTA SLASH
// ==========================================

async function slashReply(interaction, title, description, color = 0x5865F2) {
  const embed = createEmbed(title, description, color);

  if (interaction.deferred || interaction.replied) {
    return interaction.editReply({ embeds: [embed] });
  }

  return interaction.reply({ embeds: [embed] });
}

// ==========================================
// EVENTO DE INTERACCIONES
// ==========================================

client.on('interactionCreate', async interaction => {
  try {
    if (interaction.isButton()) {
      await handleInteractionButton(interaction);
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const command = interaction.commandName;

    if (command === 'help') {
      const embed = createEmbed(
        '📚 Biuter JR | Ayuda',
        'Moderación: `/warn`, `/warnings`, `/clearwarnings`, `/kick`, `/ban`, `/unban`, `/timeout`, `/untimeout`, `/clear`, `/lock`, `/unlock`, `/slowmode`.\n\n' +
        'Diversión: `/8ball`, `/dice`, `/coin`, `/joke`, `/ping`.\n\n' +
        'Interacciones: `/kiss`, `/abrazo`, `/slap`, `/highfive`, `/pat`, `/interacciones`.'
      );
      return interaction.reply({ embeds: [embed] });
    }

    if (interactionTypes[command]) {
      const target = interaction.options.getMember('usuario');

      if (!target) {
        return interaction.reply({
          content: 'No encontré a ese usuario en el servidor.',
          ephemeral: true
        });
      }

      await sendInteractionRequest(interaction, command, target);
      return;
    }

    if (command === 'interacciones') {
      const target = interaction.options.getUser('usuario');

      return interaction.reply({
        embeds: [
          createInteractionStatsEmbed(
            interaction.guildId,
            interaction.user.id,
            target.id
          )
        ]
      });
    }

    if (command === 'ping') {
      return interaction.reply(
        `🏓 Pong! API: ${Math.round(client.ws.ping)}ms`
      );
    }

    if (command === 'joke') {
      const jokes = [
        '¿Qué hace una abeja en el gimnasio? ¡Zum-ba!',
        '¿Qué le dice un techo a otro? Techo de menos.',
        '¿Cuál es el colmo de un jardinero? Que lo dejen plantado.'
      ];

      return interaction.reply(
        jokes[Math.floor(Math.random() * jokes.length)]
      );
    }

    if (command === 'coin') {
      return interaction.reply(
        `🪙 Salió **${Math.random() < 0.5 ? 'Cara' : 'Cruz'}**.`
      );
    }

    if (command === 'dice') {
      return interaction.reply(
        `🎲 Salió **${Math.floor(Math.random() * 6) + 1}**.`
      );
    }

    if (command === '8ball') {
      const answers = [
        'Sí, definitivamente.',
        'Es muy probable.',
        'Puede ser.',
        'No parece probable.',
        'Definitivamente no.'
      ];

      return interaction.reply(
        `🎱 ${answers[Math.floor(Math.random() * answers.length)]}`
      );
    }

    if (command === 'avatar') {
      const user = interaction.options.getUser('usuario') || interaction.user;

      const embed = createEmbed('🖼️ Avatar', `Avatar de ${user}`)
        .setImage(user.displayAvatarURL({ size: 1024 }));

      return interaction.reply({ embeds: [embed] });
    }

    if (command === 'userinfo') {
      const user = interaction.options.getUser('usuario') || interaction.user;
      const member = await interaction.guild.members.fetch(user.id);

      const embed = createEmbed(
        '👤 Información del usuario',
        `**Usuario:** ${user.tag}\n**ID:** ${user.id}\n**Cuenta creada:** <t:${Math.floor(user.createdTimestamp / 1000)}:F>\n**Entró al servidor:** <t:${Math.floor(member.joinedTimestamp / 1000)}:F>`
      ).setThumbnail(user.displayAvatarURL());

      return interaction.reply({ embeds: [embed] });
    }

    if (command === 'serverinfo') {
      const guild = interaction.guild;

      return interaction.reply({
        embeds: [
          createEmbed(
            '🏠 Información del servidor',
            `**Nombre:** ${guild.name}\n**Miembros:** ${guild.memberCount}\n**Canales:** ${guild.channels.cache.size}\n**Roles:** ${guild.roles.cache.size}`
          )
        ]
      });
    }

    // Los comandos de moderación slash se procesarán aquí.
    // No se ejecutan sin comprobar permisos y jerarquía de roles.

    return interaction.reply({
      content: 'Este comando todavía no tiene su ejecución configurada.',
      ephemeral: true
    });

  } catch (error) {
    console.error('Error en interacción:', error);

    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: 'Ocurrió un error al ejecutar el comando.',
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// ==========================================
// INICIO DEL BOT
// ==========================================

client.once('ready', async () => {
  console.log(`Biuter JR conectado como ${client.user.tag}`);

  client.user.setActivity('Biuter JR 1.5', {
    type: ActivityType.Playing
  });

  try {
    await registerSlashCommands();
  } catch (error) {
    console.error('Error registrando slash commands:', error);
  }
});

client.login(TOKEN);        