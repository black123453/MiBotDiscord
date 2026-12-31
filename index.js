// ==========================================
// BIUTER JR 1.5
// PARTE 1/3 - CONFIGURACIÓN Y SISTEMAS BASE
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
const PREFIX = '-';

const COLOR = 0x5865F2;
const SUCCESS = 0x57F287;
const WARNING = 0xFEE75C;
const DANGER = 0xED4245;

const DATA_DIR = path.join(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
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
// ARCHIVOS Y DATOS
// ==========================================

const warningsPath = path.join(DATA_DIR, 'warnings.json');
const interactionsPath = path.join(DATA_DIR, 'interactions.json');

function loadJSON(file, fallback = {}) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(fallback, null, 2));
      return fallback;
    }

    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`Error leyendo ${file}:`, error);
    return fallback;
  }
}

function saveJSON(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error(`Error guardando ${file}:`, error);
  }
}

const warnings = loadJSON(warningsPath);
const interactionStats = loadJSON(interactionsPath);

// Solicitudes pendientes
const pendingRequests = new Map();

// Evita solicitudes repetidas
const REQUEST_TIMEOUT = 120000;

// ==========================================
// EMBEDS
// ==========================================

function makeEmbed(title, description, color = COLOR) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'Biuter JR • Versión 1.5' })
    .setTimestamp();
}

async function respond(source, embed) {
  if (source.isChatInputCommand?.()) {
    if (source.replied || source.deferred) {
      return source.followUp({ embeds: [embed] });
    }

    return source.reply({ embeds: [embed] });
  }

  return source.reply({ embeds: [embed] });
}

async function fail(source, description) {
  const embed = makeEmbed(
    '⚠️ No se pudo completar',
    description,
    DANGER
  );

  return respond(source, embed);
}

async function success(source, title, description) {
  return respond(
    source,
    makeEmbed(title, description, SUCCESS)
  );
}

// ==========================================
// UTILIDADES
// ==========================================

function randomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getReason(args, startAt = 0) {
  return args.slice(startAt).join(' ').trim() ||
    'Sin razón especificada';
}

function getDuration(value) {
  const match = String(value || '').match(/^(\d+)(s|m|h|d)$/i);

  if (!match) return null;

  const units = {
    s: 1000,
    m: 60000,
    h: 3600000,
    d: 86400000
  };

  const amount = Number(match[1]);

  if (!Number.isSafeInteger(amount) || amount < 1) {
    return null;
  }

  return amount * units[match[2].toLowerCase()];
}

function getMember(message) {
  return message.mentions.members.first() || null;
}

// ==========================================
// SISTEMA DE ESTADÍSTICAS
// ==========================================

function getInteractionKey(guildId, type, user1, user2) {
  return [
    guildId,
    type,
    ...[user1, user2].sort()
  ].join(':');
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

  saveJSON(interactionsPath, interactionStats);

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
// TIPOS DE INTERACCIÓN
// ==========================================

const interactionTypes = {
  kiss: {
    name: 'Beso',
    emoji: '💗',
    description: 'solicita un beso'
  },

  abrazo: {
    name: 'Abrazo',
    emoji: '🫂',
    description: 'solicita un abrazo'
  },

  slap: {
    name: 'Broma',
    emoji: '👋',
    description: 'solicita una interacción de broma'
  },

  highfive: {
    name: 'Choca esos cinco',
    emoji: '🙌',
    description: 'solicita chocar los cinco'
  },

  pat: {
    name: 'Palmadita amistosa',
    emoji: '🐾',
    description: 'solicita una palmada amistosa'
  }
};

// ==========================================
// SISTEMA DE SOLICITUDES
// ==========================================

function createRequestId() {
  return `interaction_${Date.now()}_${randomNumber(1000, 9999)}`;
}

function createRequestButtons(requestId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`accept_${requestId}`)
      .setLabel('Aceptar')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId(`reject_${requestId}`)
      .setLabel('Rechazar')
      .setEmoji('❌')
      .setStyle(ButtonStyle.Danger)
  );
}

// ==========================================
// COMPROBACIONES DE SEGURIDAD
// ==========================================

function validateInteraction(author, target, type) {
  if (!target) {
    return 'Debes mencionar a un usuario.';
  }

  if (target.id === author.id) {
    return 'No puedes enviarte una solicitud a ti mismo.';
  }

  if (target.bot) {
    return 'No puedes enviar solicitudes a otros bots.';
  }

  if (!interactionTypes[type]) {
    return 'Esta interacción no existe.';
  }

  return null;
}

// ==========================================
// FIN DE LA PARTE 1
// ==========================================
  // ==========================================
// BIUTER JR 1.5
// PARTE 2/3 - SOLICITUDES Y BOTONES
// ==========================================

// ==========================================
// ENVIAR SOLICITUD
// ==========================================

async function sendInteractionRequest(source, type, target) {
  const author = source.user || source.author;

  const error = validateInteraction(author, target, type);

  if (error) {
    return source.reply({
      content: `❌ ${error}`,
      ephemeral: source.isChatInputCommand?.() || false
    });
  }

  // Evitar solicitudes repetidas
  for (const request of pendingRequests.values()) {
    if (
      request.authorId === author.id &&
      request.targetId === target.id &&
      request.type === type
    ) {
      return source.reply({
        content: '⚠️ Ya tienes una solicitud igual pendiente.',
        ephemeral: source.isChatInputCommand?.() || false
      });
    }
  }

  const info = interactionTypes[type];
  const requestId = createRequestId();

  const embed = makeEmbed(
    `${info.emoji} Nueva solicitud de ${info.name}`,
    `**${author}** ${info.description} a **${target}**.\n\n` +
    `${target}, ¿aceptas esta solicitud?\n\n` +
    `⏳ Tienes 2 minutos para responder.`,
    COLOR
  );

  const message = await source.channel.send({
    content: `${target}`,
    embeds: [embed],
    components: [createRequestButtons(requestId)]
  });

  const request = {
    id: requestId,
    type,
    authorId: author.id,
    targetId: target.id,
    guildId: source.guildId,
    channelId: source.channelId,
    messageId: message.id,
    timer: null
  };

  pendingRequests.set(requestId, request);

  // Expirar solicitud después de 2 minutos
  request.timer = setTimeout(async () => {
    const current = pendingRequests.get(requestId);

    if (!current) return;

    pendingRequests.delete(requestId);

    try {
      await message.edit({
        embeds: [
          makeEmbed(
            '⌛ Solicitud expirada',
            `La solicitud de ${info.name} ya no está disponible.`,
            WARNING
          )
        ],
        components: []
      });
    } catch (error) {
      console.error('Error expirando solicitud:', error);
    }
  }, REQUEST_TIMEOUT);

  if (source.isChatInputCommand?.()) {
    return source.reply({
      content: '✅ Solicitud enviada.',
      ephemeral: true
    });
  }

  return source.reply({
    content: '✅ Solicitud enviada.'
  });
}

// ==========================================
// PROCESAR BOTONES
// ==========================================

async function handleInteractionButton(interaction) {
  const customId = interaction.customId;

  if (
    !customId.startsWith('accept_') &&
    !customId.startsWith('reject_')
  ) {
    return false;
  }

  const accepted = customId.startsWith('accept_');
  const requestId = customId.slice(
    accepted ? 7 : 7
  );

  const request = pendingRequests.get(requestId);

  if (!request) {
    await interaction.reply({
      content: '⌛ Esta solicitud ya expiró o no existe.',
      ephemeral: true
    });

    return true;
  }

  // Solo la persona mencionada puede responder
  if (interaction.user.id !== request.targetId) {
    await interaction.reply({
      content: '❌ Esta solicitud no es para ti.',
      ephemeral: true
    });

    return true;
  }

  // Evitar que una solicitud de otro servidor sea procesada
  if (interaction.guildId !== request.guildId) {
    await interaction.reply({
      content: '❌ Esta solicitud no pertenece a este servidor.',
      ephemeral: true
    });

    return true;
  }

  clearTimeout(request.timer);
  pendingRequests.delete(requestId);

  const info = interactionTypes[request.type];

  if (!accepted) {
    await interaction.update({
      embeds: [
        makeEmbed(
          `${info.emoji} Solicitud rechazada`,
          `<@${request.targetId}> rechazó la solicitud de <@${request.authorId}>.`,
          DANGER
        )
      ],
      components: []
    });

    return true;
  }

  // Seleccionar GIF aleatorio
  const gifUrl = getRandomGif(request.type);

  // Registrar solamente las aceptadas
  const total = addInteraction(
    request.guildId,
    request.type,
    request.authorId,
    request.targetId
  );

  const resultEmbed = makeEmbed(
    `${info.emoji} ¡Solicitud aceptada!`,
    `<@${request.targetId}> aceptó la solicitud de <@${request.authorId}>.\n\n` +
    `**Interacciones aceptadas entre ambos:** ${total}`,
    SUCCESS
  );

  if (gifUrl) {
    resultEmbed.setImage(gifUrl);
  }

  await interaction.update({
    embeds: [resultEmbed],
    components: []
  });

  return true;
}

// ==========================================
// CONSULTAR ESTADÍSTICAS
// ==========================================

function createInteractionStatsEmbed(guildId, type, user1, user2) {
  const total = getInteractionCount(
    guildId,
    type,
    user1,
    user2
  );

  const info = interactionTypes[type];

  return makeEmbed(
    `${info.emoji} Estadísticas de ${info.name}`,
    `**Interacciones aceptadas:** ${total}`,
    COLOR
  );
}

// ==========================================
// FIN DE LA PARTE 2
// ==========================================// ==========================================
// GIF DE GIPHY
// ==========================================

const GIPHY_API_KEY = process.env.GIPHY_API_KEY;

const gifCache = {};

const gifSearches = {
  kiss: 'anime cute kiss',
  abrazo: 'anime cute hug',
  slap: 'cartoon funny slap',
  highfive: 'anime high five',
  pat: 'anime head pat'
};

async function getRandomGif(type) {
  if (!GIPHY_API_KEY) {
    console.error('Falta configurar GIPHY_API_KEY');
    return null;
  }

  try {
    if (!gifCache[type] || gifCache[type].length < 100) {
      const results = [];

      for (let offset = 0; offset < 100; offset += 50) {
        const params = new URLSearchParams({
          api_key: GIPHY_API_KEY,
          q: gifSearches[type],
          limit: '50',
          offset: String(offset),
          rating: 'g',
          lang: 'es'
        });

        const response = await fetch(
          `https://api.giphy.com/v1/gifs/search?${params}`
        );

        if (!response.ok) {
          throw new Error(`GIPHY respondió ${response.status}`);
        }

        const data = await response.json();

        for (const gif of data.data || []) {
          const url = gif.images?.original?.url;

          if (url) results.push(url);
        }
      }

      gifCache[type] = [...new Set(results)];
    }

    const gifs = gifCache[type];

    if (!gifs || gifs.length === 0) return null;

    return gifs[randomNumber(0, gifs.length - 1)];

  } catch (error) {
    console.error('Error obteniendo GIF:', error);
    return null;
  }
}

// ==========================================
// COMANDOS DE INTERACCIÓN
// ==========================================

const interactionSlashCommands = Object.keys(interactionTypes).map(type =>
  new SlashCommandBuilder()
    .setName(type)
    .setDescription(`Solicitar ${interactionTypes[type].name}`)
    .addUserOption(option =>
      option
        .setName('usuario')
        .setDescription('Usuario al que enviar la solicitud')
        .setRequired(true)
    )
);

const statsSlashCommand = new SlashCommandBuilder()
  .setName('interacciones')
  .setDescription('Consultar interacciones aceptadas')
  .addStringOption(option =>
    option
      .setName('tipo')
      .setDescription('Tipo de interacción')
      .setRequired(true)
      .addChoices(
        { name: 'Beso', value: 'kiss' },
        { name: 'Abrazo', value: 'abrazo' },
        { name: 'Broma', value: 'slap' },
        { name: 'Choca esos cinco', value: 'highfive' },
        { name: 'Palmadita', value: 'pat' }
      )
  )
  .addUserOption(option =>
    option
      .setName('usuario')
      .setDescription('Usuario para consultar')
      .setRequired(true)
  );

const interactionCommands = [
  ...interactionSlashCommands,
  statsSlashCommand
];

// ==========================================
// REGISTRAR COMANDOS SLASH
// ==========================================

async function registerInteractionCommands() {
  if (!CLIENT_ID || !TOKEN) {
    console.log('Falta CLIENT_ID o DISCORD_TOKEN.');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(TOKEN);

  await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    {
      body: interactionCommands.map(command => command.toJSON())
    }
  );

  console.log('Comandos de interacción registrados.');
}

// ==========================================
// COMANDOS CON PREFIJO
// ==========================================

client.on('messageCreate', async message => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift()?.toLowerCase();

  if (interactionTypes[command]) {
    const target = message.mentions.users.first();

    if (!target) {
      return message.reply(
        `❌ Uso correcto: \`${PREFIX}${command} @usuario\``
      );
    }

    return sendInteractionRequest(
      message,
      command,
      target
    );
  }

  if (command === 'interacciones') {
    const type = args[0]?.toLowerCase();
    const target = message.mentions.users.first();

    if (!interactionTypes[type] || !target) {
      return message.reply(
        'Uso: `-interacciones kiss @usuario`'
      );
    }

    const embed = createInteractionStatsEmbed(
      message.guildId,
      type,
      message.author.id,
      target.id
    );

    return message.reply({ embeds: [embed] });
  }
});

// ==========================================
// COMANDOS SLASH Y BOTONES
// ==========================================

client.on('interactionCreate', async interaction => {
  try {
    if (interaction.isButton()) {
      await handleInteractionButton(interaction);
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const command = interaction.commandName;

    if (interactionTypes[command]) {
      const target = interaction.options.getUser('usuario');

      await sendInteractionRequest(
        interaction,
        command,
        target
      );

      return;
    }

    if (command === 'interacciones') {
      const type = interaction.options.getString('tipo');
      const target = interaction.options.getUser('usuario');

      const embed = createInteractionStatsEmbed(
        interaction.guildId,
        type,
        interaction.user.id,
        target.id
      );

      await interaction.reply({ embeds: [embed] });
    }

  } catch (error) {
    console.error('Error en interacción:', error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: '❌ Ocurrió un error al procesar el comando.',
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
    await registerInteractionCommands();
  } catch (error) {
    console.error('Error registrando comandos:', error);
  }
});

if (!TOKEN) {
  console.error('No se encontró DISCORD_TOKEN.');
  process.exit(1);
}

client.login(TOKEN);


    