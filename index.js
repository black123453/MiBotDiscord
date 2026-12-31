
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  PermissionsBitField,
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
// ALMACENAMIENTO
// ==========================================

const warningsPath = path.join(__dirname, 'warnings.json');
const kissesPath = path.join(__dirname, 'kiss-counts.json');

function loadJSON(file) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '{}');
    }

    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error('Error leyendo archivo:', file, error);
    return {};
  }
}

function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

const warnings = loadJSON(warningsPath);
const kissCounts = loadJSON(kissesPath);

// ==========================================
// EMBEDS Y RESPUESTAS
// ==========================================

function makeEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

async function respond(message, embed) {
  return message.reply({ embeds: [embed] });
}

async function fail(message, description) {
  return message.reply({
    embeds: [
      makeEmbed('❌ ERROR', description).setColor(0xED4245)
    ]
  });
}

function getReason(args, start = 0) {
  return args.slice(start).join(' ') || 'Sin razón especificada';
}

function getDuration(input) {
  const match = input?.match(/^(\d+)(s|m|h|d)$/i);

  if (!match) return null;

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();

  const multipliers = {
    s: 1000,
    m: 60000,
    h: 3600000,
    d: 86400000
  };

  const duration = amount * multipliers[unit];

  if (duration < 1000 || duration > 28 * 86400000) {
    return null;
  }

  return duration;
}

// ==========================================
// PERMISOS
// ==========================================

async function checkModeration(message, permission) {
  if (!message.member.permissions.has(permission)) {
    await fail(message, 'No tienes permiso para usar este comando.');
    return false;
  }

  const botMember = message.guild.members.me;

  if (!botMember || !botMember.permissions.has(permission)) {
    await fail(message, 'No tengo los permisos necesarios.');
    return false;
  }

  return true;
}

async function checkSlashModeration(interaction, permission) {
  if (!interaction.memberPermissions?.has(permission)) {
    await interaction.reply({
      content: '❌ No tienes permiso para usar este comando.',
      ephemeral: true
    });
    return false;
  }

  const botMember = interaction.guild.members.me;

  if (!botMember || !botMember.permissions.has(permission)) {
    await interaction.reply({
      content: '❌ No tengo los permisos necesarios.',
      ephemeral: true
    });
    return false;
  }

  return true;
}

// ==========================================
// FUNCIONES AUXILIARES
// ==========================================

async function sendDM(member, embed) {
  try {
    await member.send({ embeds: [embed] });
    return true;
  } catch {
    return false;
  }
}

function randomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getTarget(message) {
  return message.mentions.members.first();
}

function getSlashTarget(interaction) {
  return interaction.options.getMember('usuario');
}

// ==========================================
// COMANDOS SLASH
// ==========================================

const slashCommands = [
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Muestra todos los comandos'),

  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Advierte a un usuario')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario que recibirá la advertencia')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('razon')
        .setDescription('Motivo de la advertencia')
        .setRequired(false)),

  new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Consulta las advertencias de un usuario')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario que quieres consultar')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('clearwarnings')
    .setDescription('Elimina las advertencias de un usuario')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario que quieres limpiar')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Aplica un tiempo de silencio')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario que recibirá el timeout')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('duracion')
        .setDescription('Ejemplo: 10m, 2h, 1d')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('razon')
        .setDescription('Motivo')
        .setRequired(false)),

  new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('Retira el timeout')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsa a un usuario')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario que será expulsado')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('razon')
        .setDescription('Motivo')
        .setRequired(false)),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Banea a un usuario')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario que será baneado')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('razon')
        .setDescription('Motivo')
        .setRequired(false)),

  new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Desbanea a un usuario')
    .addStringOption(option =>
      option.setName('id')
        .setDescription('ID del usuario')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Elimina mensajes')
    .addIntegerOption(option =>
      option.setName('cantidad')
        .setDescription('Cantidad de mensajes')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('roleadd')
    .setDescription('Añade un rol')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario')
        .setRequired(true))
    .addRoleOption(option =>
      option.setName('rol')
        .setDescription('Rol que se añadirá')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('roleremove')
    .setDescription('Retira un rol')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario')
        .setRequired(true))
    .addRoleOption(option =>
      option.setName('rol')
        .setDescription('Rol que se retirará')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Muestra información de un usuario')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario')
        .setRequired(false)),

  new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Muestra información del servidor'),

  new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Muestra un avatar')
    .addUserOption(option =>
      option.setName('usuario')
        .setDescription('Usuario')
        .setRequired(false)),

  new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Crea una encuesta')
    .addStringOption(option =>
      option.setName('pregunta')
        .setDescription('Pregunta de la encuesta')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Consulta la bola mágica')
    .addStringOption(option =>
      option.setName('pregunta')
        .setDescription('Tu pregunta')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('dado')
    .setDescription('Lanza un dado'),

  new SlashCommandBuilder()
    .setName('coinflip')
    .setDescription('Lanza una moneda'),

  new SlashCommandBuilder()
    .setName('sorteo')
    .setDescription('Elige un ganador entre usuarios')
    .addUserOption(option =>
      option.setName('usuario1')
        .setDescription('Primer participante')
        .setRequired(true))
    .addUserOption(option =>
      option.setName('usuario2')
        .setDescription('Segundo participante')
        .setRequired(true))
];


// ==========================================
// REGISTRO DE COMANDOS SLASH
// ==========================================

async function registerSlashCommands() {
  if (!CLIENT_ID) {
    console.error('Falta configurar CLIENT_ID en FadeHost.');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(TOKEN);

  try {
    await rest.put(
      Routes.applicationCommands(CLIENT_ID),
      { body: slashCommands.map(command => command.toJSON()) }
    );

    console.log('Comandos slash registrados correctamente.');
  } catch (error) {
    console.error('Error registrando slash:', error);
  }
}

// ==========================================
// COMANDOS CON PREFIJO
// ==========================================

client.on('messageCreate', async message => {
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift()?.toLowerCase();

  if (!command) return;

  try {

    // AYUDA
    if (command === 'help' || command === 'ayuda') {
      return respond(message, makeEmbed(
        '📚 BIUTER JR 1.4',
        '**Moderación**\n' +
        '`-warn` `-warnings` `-clearwarnings`\n' +
        '`-timeout` `-untimeout` `-kick` `-ban` `-unban`\n' +
        '`-clear` `-lock` `-unlock` `-slowmode`\n\n' +
        '**Roles**\n' +
        '`-roleadd` `-roleremove`\n\n' +
        '**Información**\n' +
        '`-userinfo` `-serverinfo` `-avatar`\n\n' +
        '**Diversión**\n' +
        '`-poll` `-8ball` `-dado` `-coinflip` `-sorteo`\n' +
        '`-kiss` `-ship` `-compatibilidad` `-roast`\n' +
        '`-abrazo` `-slap` `-highfive` `-iq` `-frase`\n\n' +
        'También puedes utilizar los comandos `/`.'
      ));
    }

    // WARN
    if (command === 'warn') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Uso: `-warn @usuario [razón]`');

      const reason = getReason(args, 1);

      warnings[member.id] = warnings[member.id] || [];
      warnings[member.id].push({
        reason,
        moderator: message.author.id,
        date: Date.now()
      });

      saveJSON(warningsPath, warnings);

      await sendDM(member, makeEmbed('⚠️ ADVERTENCIA', `Servidor: **${message.guild.name}**\nRazón: ${reason}`));

      return respond(message, makeEmbed(
        '⚠️ ADVERTENCIA REGISTRADA',
        `Usuario: ${member}\nRazón: ${reason}\nTotal: **${warnings[member.id].length}**`
      ));
    }

    // WARNINGS
    if (command === 'warnings') {
      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona a un usuario.');

      const list = warnings[member.id] || [];

      return respond(message, makeEmbed(
        '📋 ADVERTENCIAS',
        `Usuario: ${member}\nTotal: **${list.length}**\n\n` +
        (list.length ? list.map((w, i) => `**${i + 1}.** ${w.reason}`).join('\n') : 'Sin advertencias.')
      ));
    }

    // CLEARWARNINGS
    if (command === 'clearwarnings') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona a un usuario.');

      warnings[member.id] = [];
      saveJSON(warningsPath, warnings);

      return respond(message, makeEmbed('🧹 ADVERTENCIAS ELIMINADAS', `Se limpiaron las advertencias de ${member}.`));
    }

    // TIMEOUT
    if (command === 'timeout') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      const duration = getDuration(args[1]);

      if (!member || !duration) {
        return fail(message, 'Uso: `-timeout @usuario 10m [razón]`');
      }

      if (!member.moderatable) return fail(message, 'No puedo aplicar timeout a ese usuario.');

      const reason = getReason(args, 2);

      await member.timeout(duration, reason);
      await sendDM(member, makeEmbed('⏳ TIMEOUT', `Duración: ${args[1]}\nRazón: ${reason}`));

      return respond(message, makeEmbed('⏳ TIMEOUT APLICADO', `Usuario: ${member}\nDuración: **${args[1]}**\nRazón: ${reason}`));
    }

    // UNTIMEOUT
    if (command === 'untimeout') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona a un usuario.');

      if (!member.moderatable) return fail(message, 'No puedo retirar su timeout.');

      await member.timeout(null);

      return respond(message, makeEmbed('✅ TIMEOUT RETIRADO', `Usuario: ${member}`));
    }

    // KICK
    if (command === 'kick') {
      if (!await checkModeration(message, PermissionsBitField.Flags.KickMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona a un usuario.');

      if (!member.kickable) return fail(message, 'No puedo expulsar a ese usuario.');

      const reason = getReason(args, 1);

      await member.kick(reason);

      return respond(message, makeEmbed('👢 USUARIO EXPULSADO', `Usuario: ${member.user.tag}\nRazón: ${reason}`));
    }

    // BAN
    if (command === 'ban') {
      if (!await checkModeration(message, PermissionsBitField.Flags.BanMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona a un usuario.');

      if (!member.bannable) return fail(message, 'No puedo banear a ese usuario.');

      const reason = getReason(args, 1);

      await member.ban({ reason });

      return respond(message, makeEmbed('🔨 USUARIO BANEADO', `Usuario: ${member.user.tag}\nRazón: ${reason}`));
    }

    // UNBAN
    if (command === 'unban') {
      if (!await checkModeration(message, PermissionsBitField.Flags.BanMembers)) return;

      const userId = args[0];
      if (!userId) return fail(message, 'Uso: `-unban ID`');

      await message.guild.members.unban(userId);

      return respond(message, makeEmbed('✅ DESBANEADO', `ID: ${userId}`));
    }

    // CLEAR
    if (command === 'clear') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ManageMessages)) return;

      const amount = Number(args[0]);

      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        return fail(message, 'Uso: `-clear 1-100`');
      }

      const deleted = await message.channel.bulkDelete(amount, true);

      return message.channel.send(`🧹 Se eliminaron **${deleted.size}** mensajes.`);
    }

    // LOCK
    if (command === 'lock') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ManageChannels)) return;

      await message.channel.permissionOverwrites.edit(
        message.guild.roles.everyone,
        { SendMessages: false }
      );

      return respond(message, makeEmbed('🔒 CANAL BLOQUEADO', 'Se ha bloqueado el envío de mensajes.'));
    }

    // UNLOCK
    if (command === 'unlock') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ManageChannels)) return;

      await message.channel.permissionOverwrites.edit(
        message.guild.roles.everyone,
        { SendMessages: null }
      );

      return respond(message, makeEmbed('🔓 CANAL DESBLOQUEADO', 'Se ha habilitado el envío de mensajes.'));
    }

    // SLOWMODE
    if (command === 'slowmode') {
      if (!await checkModeration(message, PermissionsBitField.Flags.ManageChannels)) return;

      const seconds = Number(args[0]);

      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600) {
        return fail(message, 'Uso: `-slowmode 0-21600`');
      }

      await message.channel.setRateLimitPerUser(seconds);

      return respond(message, makeEmbed('🐢 MODO LENTO', `Tiempo establecido: **${seconds} segundos**.`));
    }

  } catch (error) {
    console.error('Error en comando con prefijo:', error);
    return fail(message, 'Ocurrió un error al ejecutar el comando.');
  }
});

// ==========================================
// COMANDOS SLASH: MODERACIÓN
// ==========================================

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand() || !interaction.guild) return;

  const command = interaction.commandName;

  try {

    if (command === 'help') {
      return interaction.reply({
        embeds: [
          makeEmbed(
            '📚 BIUTER JR 1.4',
            'Usa `/` para explorar todos los comandos disponibles.'
          )
        ]
      });
    }

    if (command === 'warn') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.ModerateMembers)) return;

      const user = interaction.options.getUser('usuario');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member) return interaction.reply({ content: 'Usuario no encontrado.', ephemeral: true });

      const reason = interaction.options.getString('razon') || 'Sin razón especificada';

      warnings[user.id] = warnings[user.id] || [];
      warnings[user.id].push({
        reason,
        moderator: interaction.user.id,
        date: Date.now()
      });

      saveJSON(warningsPath, warnings);

      await sendDM(member, makeEmbed('⚠️ ADVERTENCIA', `Servidor: **${interaction.guild.name}**\nRazón: ${reason}`));

      return interaction.reply({
        embeds: [
          makeEmbed('⚠️ ADVERTENCIA REGISTRADA', `Usuario: ${user}\nRazón: ${reason}\nTotal: **${warnings[user.id].length}**`)
        ]
      });
    }

    if (command === 'warnings') {
      const user = interaction.options.getUser('usuario');
      const list = warnings[user.id] || [];

      return interaction.reply({
        embeds: [
          makeEmbed(
            '📋 ADVERTENCIAS',
            `Usuario: ${user}\nTotal: **${list.length}**\n\n` +
            (list.length ? list.map((w, i) => `**${i + 1}.** ${w.reason}`).join('\n') : 'Sin advertencias.')
          )
        ]
      });
    }

    if (command === 'clearwarnings') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.ModerateMembers)) return;

      const user = interaction.options.getUser('usuario');

      warnings[user.id] = [];
      saveJSON(warningsPath, warnings);

      return interaction.reply({
        embeds: [makeEmbed('🧹 ADVERTENCIAS ELIMINADAS', `Se limpiaron las advertencias de ${user}.`)]
      });
    }

    if (command === 'timeout') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.ModerateMembers)) return;

      const user = interaction.options.getUser('usuario');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      const durationText = interaction.options.getString('duracion');
      const duration = getDuration(durationText);

      if (!member || !duration) {
        return interaction.reply({ content: 'Usuario o duración inválida.', ephemeral: true });
      }

      if (!member.moderatable) {
        return interaction.reply({ content: 'No puedo aplicar timeout a ese usuario.', ephemeral: true });
      }

      const reason = interaction.options.getString('razon') || 'Sin razón especificada';

      await member.timeout(duration, reason);
      await sendDM(member, makeEmbed('⏳ TIMEOUT', `Duración: ${durationText}\nRazón: ${reason}`));

      return interaction.reply({
        embeds: [makeEmbed('⏳ TIMEOUT APLICADO', `Usuario: ${user}\nDuración: **${durationText}**\nRazón: ${reason}`)]
      });
    }

    if (command === 'untimeout') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.ModerateMembers)) return;

      const user = interaction.options.getUser('usuario');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member || !member.moderatable) {
        return interaction.reply({ content: 'No puedo retirar el timeout.', ephemeral: true });
      }

      await member.timeout(null);

      return interaction.reply({
        embeds: [makeEmbed('✅ TIMEOUT RETIRADO', `Usuario: ${user}`)]
      });
    }

    if (command === 'kick') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.KickMembers)) return;

      const user = interaction.options.getUser('usuario');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member || !member.kickable) {
        return interaction.reply({ content: 'No puedo expulsar a ese usuario.', ephemeral: true });
      }

      const reason = interaction.options.getString('razon') || 'Sin razón especificada';

      await member.kick(reason);

      return interaction.reply({
        embeds: [makeEmbed('👢 USUARIO EXPULSADO', `Usuario: ${user}\nRazón: ${reason}`)]
      });
    }

    if (command === 'ban') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.BanMembers)) return;

      const user = interaction.options.getUser('usuario');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member || !member.bannable) {
        return interaction.reply({ content: 'No puedo banear a ese usuario.', ephemeral: true });
      }

      const reason = interaction.options.getString('razon') || 'Sin razón especificada';

      await member.ban({ reason });

      return interaction.reply({
        embeds: [makeEmbed('🔨 USUARIO BANEADO', `Usuario: ${user}\nRazón: ${reason}`)]
      });
    }

    if (command === 'unban') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.BanMembers)) return;

      const userId = interaction.options.getString('id');

      await interaction.guild.members.unban(userId);

      return interaction.reply({
        embeds: [makeEmbed('✅ DESBANEADO', `ID: ${userId}`)]
      });
    }

    if (command === 'clear') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.ManageMessages)) return;

      const amount = interaction.options.getInteger('cantidad');

      const deleted = await interaction.channel.bulkDelete(amount, true);

      return interaction.reply({
        content: `🧹 Se eliminaron **${deleted.size}** mensajes.`,
        ephemeral: true
      });
    }

    if (command === 'roleadd' || command === 'roleremove') {
      if (!await checkSlashModeration(interaction, PermissionsBitField.Flags.ManageRoles)) return;

      const user = interaction.options.getUser('usuario');
      const role = interaction.options.getRole('rol');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member || !role.editable) {
        return interaction.reply({ content: 'No puedo administrar ese rol.', ephemeral: true });
      }

      if (command === 'roleadd') {
        await member.roles.add(role);
      } else {
        await member.roles.remove(role);
      }

      return interaction.reply({
        embeds: [
          makeEmbed('⚙️ ROLES ACTUALIZADOS', `Usuario: ${user}\nRol: ${role}\nAcción: ${command === 'roleadd' ? 'Añadido' : 'Retirado'}`)
        ]
      });
    }

  } catch (error) {
    console.error('Error en slash:', error);

    const response = {
      content: '❌ Ocurrió un error al ejecutar el comando.',
      ephemeral: true
    };

    if (interaction.replied || interaction.deferred) {
      return interaction.followUp(response).catch(() => {});
    }

    return interaction.reply(response).catch(() => {});
  }
});

// ==========================================
// COMANDOS DE DIVERSIÓN CON PREFIJO
// ==========================================

client.on('messageCreate', async message => {
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift()?.toLowerCase();

  if (!command) return;

  try {

    // KISS
    if (command === 'kiss') {
      const target = message.mentions.members.first();
      if (!target) return fail(message, 'Menciona a alguien.');
      if (target.id === message.author.id || target.user.bot) {
        return fail(message, 'Elige otro usuario.');
      }

      const key = [message.guild.id, message.author.id, target.id].sort().join('-');
      kissCounts[key] = (kissCounts[key] || 0) + 1;
      saveJSON(kissesPath, kissCounts);

      const embed = makeEmbed(
        '💗 UN BESO',
        `**${message.author} ha besado a ${target}.**\n\nLlevan **${kissCounts[key]} besos**.`
      ).setImage('https://media.tenor.com/WpPXivxLqC8AAAAd/anime-kiss.gif');

      return message.reply({ embeds: [embed] });
    }

    // ABRAZO
    if (command === 'abrazo') {
      const target = message.mentions.members.first();
      if (!target) return fail(message, 'Menciona a alguien.');

      const embed = makeEmbed('🫂 ABRAZO', `${message.author} le ha dado un abrazo a ${target}.`)
        .setImage('https://media.tenor.com/2roX3uxz_68AAAAM/hug-anime.gif');

      return message.reply({ embeds: [embed] });
    }

    // SLAP
    if (command === 'slap') {
      const target = message.mentions.members.first();
      if (!target) return fail(message, 'Menciona a alguien.');

      const embed = makeEmbed('👋 BOFETADA DE CARICATURA', `${message.author} le dio una bofetada de caricatura a ${target}.`)
        .setImage('https://media.tenor.com/4v6zG7J7Q1QAAAAM/anime-slap.gif');

      return message.reply({ embeds: [embed] });
    }

    // HIGHFIVE
    if (command === 'highfive') {
      const target = message.mentions.members.first();
      if (!target) return fail(message, 'Menciona a alguien.');

      return message.reply({
        embeds: [
          makeEmbed('🙌 CHOCA ESOS CINCO', `${message.author} chocó los cinco con ${target}.`)
        ]
      });
    }

    // SHIP
    if (command === 'ship') {
      const users = message.mentions.users;
      if (users.size < 2) return fail(message, 'Menciona a dos usuarios.');

      const list = [...users.values()].slice(0, 2);
      const percentage = randomNumber(0, 100);

      return respond(message, makeEmbed(
        '💞 COMPATIBILIDAD',
        `${list[0]} + ${list[1]}\n\n**Compatibilidad:** ${percentage}%`
      ));
    }

    // COMPATIBILIDAD
    if (command === 'compatibilidad') {
      const target = message.mentions.users.first();
      if (!target) return fail(message, 'Menciona a alguien.');

      const percentage = randomNumber(0, 100);

      return respond(message, makeEmbed(
        '💗 COMPATIBILIDAD',
        `${message.author} + ${target}\n\n**Resultado:** ${percentage}%`
      ));
    }

    // ROAST
    if (command === 'roast') {
      const target = message.mentions.members.first();
      if (!target) return fail(message, 'Menciona a alguien.');

      const jokes = [
        'Tienes menos batería que un teléfono viejo.',
        'Tu WiFi tiene más personalidad que tú.',
        'Eres la razón por la que los tutoriales tienen instrucciones.',
        'Hasta el modo avión tiene más conexión.',
        'Tu suerte necesita una actualización.'
      ];

      return respond(message, makeEmbed(
        '🔥 ROAST',
        `${target}\n\n${jokes[randomNumber(0, jokes.length - 1)]}`
      ));
    }

    // IQ
    if (command === 'iq') {
      const target = message.mentions.users.first() || message.author;

      return respond(message, makeEmbed(
        '🧠 MEDIDOR DE IQ',
        `${target} tiene **${randomNumber(1, 200)} IQ**.\n\n*Resultado totalmente aleatorio.*`
      ));
    }

    // GAY
    if (command === 'gay' || command === 'howgay') {
      const target = message.mentions.users.first() || message.author;

      return respond(message, makeEmbed(
        '🌈 MEDIDOR DE MEME',
        `${target}: **${randomNumber(0, 100)}%**\n\n*Porcentaje aleatorio, solo por diversión.*`
      ));
    }

    // FRASE
    if (command === 'frase') {
      const phrases = [
        'El éxito empieza cuando dejas de rendirte.',
        'No todo lo que brilla es oro.',
        'Un día sin reír es un día perdido.',
        'La paciencia también es una habilidad.',
        'Hasta los mejores necesitan descansar.'
      ];

      return respond(message, makeEmbed(
        '💬 FRASE DEL DÍA',
        phrases[randomNumber(0, phrases.length - 1)]
      ));
    }

    // DADO
    if (command === 'dado') {
      return respond(message, makeEmbed(
        '🎲 DADO',
        `Salió el número **${randomNumber(1, 6)}**.`
      ));
    }

    // MONEDA
    if (command === 'coinflip') {
      return respond(message, makeEmbed(
        '🪙 MONEDA',
        `Resultado: **${Math.random() < 0.5 ? 'Cara' : 'Cruz'}**.`
      ));
    }

    // 8BALL
    if (command === '8ball') {
      if (!args.length) return fail(message, 'Escribe una pregunta.');

      const answers = [
        'Sí, definitivamente.',
        'No lo creo.',
        'Puede ser.',
        'Todo apunta a que sí.',
        'Inténtalo más tarde.',
        'Las señales dicen que no.'
      ];

      return respond(message, makeEmbed(
        '🎱 BOLA MÁGICA',
        `**Pregunta:** ${args.join(' ')}\n\n**Respuesta:** ${answers[randomNumber(0, answers.length - 1)]}`
      ));
    }

    // DADO PERSONALIZADO
    if (command === 'moneda') {
      return respond(message, makeEmbed(
        '🪙 LANZAMIENTO',
        Math.random() < 0.5 ? 'Salió cara.' : 'Salió cruz.'
      ));
    }

  } catch (error) {
    console.error('Error en diversión:', error);
    return fail(message, 'No se pudo ejecutar el comando.');
  }
});

// ==========================================
// INFORMACIÓN SLASH Y DIVERSIÓN SLASH
// ==========================================

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand() || !interaction.guild) return;

  const command = interaction.commandName;

  try {

    if (command === 'dado') {
      return interaction.reply({
        embeds: [makeEmbed('🎲 DADO', `Salió el número **${randomNumber(1, 6)}**.`)]
      });
    }

    if (command === 'coinflip') {
      return interaction.reply({
        embeds: [makeEmbed('🪙 MONEDA', `Resultado: **${Math.random() < 0.5 ? 'Cara' : 'Cruz'}**.`)]
      });
    }

    if (command === '8ball') {
      const question = interaction.options.getString('pregunta');

      const answers = [
        'Sí, definitivamente.',
        'No lo creo.',
        'Puede ser.',
        'Todo apunta a que sí.',
        'Inténtalo más tarde.'
      ];

      return interaction.reply({
        embeds: [
          makeEmbed('🎱 BOLA MÁGICA', `**Pregunta:** ${question}\n\n**Respuesta:** ${answers[randomNumber(0, answers.length - 1)]}`)
        ]
      });
    }

    if (command === 'poll') {
      const question = interaction.options.getString('pregunta');

      const poll = await interaction.reply({
        embeds: [makeEmbed('📊 ENCUESTA', question)],
        fetchReply: true
      });

      await poll.react('👍');
      await poll.react('👎');
      return;
    }

    if (command === 'userinfo') {
      const user = interaction.options.getUser('usuario') || interaction.user;
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      return interaction.reply({
        embeds: [
          makeEmbed(
            '👤 INFORMACIÓN',
            `**Usuario:** ${user.tag}\n` +
            `**ID:** ${user.id}\n` +
            `**Cuenta creada:** <t:${Math.floor(user.createdTimestamp / 1000)}:D>\n` +
            `**Entró al servidor:** ${member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : 'Desconocido'}`
          ).setThumbnail(user.displayAvatarURL())
        ]
      });
    }

    if (command === 'serverinfo') {
      const guild = interaction.guild;

      return interaction.reply({
        embeds: [
          makeEmbed(
            '🏰 INFORMACIÓN DEL SERVIDOR',
            `**Nombre:** ${guild.name}\n` +
            `**Miembros:** ${guild.memberCount}\n` +
            `**Canales:** ${guild.channels.cache.size}\n` +
            `**Roles:** ${guild.roles.cache.size}`
          )
        ]
      });
    }

    if (command === 'avatar') {
      const user = interaction.options.getUser('usuario') || interaction.user;

      return interaction.reply({
        embeds: [
          makeEmbed('🖼️ AVATAR', `[Abrir imagen](${user.displayAvatarURL({ size: 1024 })})`)
            .setImage(user.displayAvatarURL({ size: 1024 }))
        ]
      });
    }

    if (command === 'kiss' || command === 'abrazo' || command === 'slap' || command === 'highfive' ||
        command === 'ship' || command === 'compatibilidad' || command === 'roast' ||
        command === 'iq' || command === 'frase') {
      return interaction.reply({
        content: 'Este comando está disponible por prefijo. Próximamente tendrá su versión slash.'
      });
    }

  } catch (error) {
    console.error('Error en slash de diversión:', error);

    if (interaction.replied || interaction.deferred) {
      return interaction.followUp({
        content: '❌ Ocurrió un error.',
        ephemeral: true
      }).catch(() => {});
    }

    return interaction.reply({
      content: '❌ Ocurrió un error.',
      ephemeral: true
    }).catch(() => {});
  }
});

// ==========================================
// INICIO DEL BOT
// ==========================================

client.once('ready', async () => {
  console.log(`Biuter JR conectado como ${client.user.tag}`);

  client.user.setActivity('Biuter JR 1.4', {
    type: ActivityType.Playing
  });

  await registerSlashCommands();
});

if (!TOKEN) {
  console.error('Falta configurar DISCORD_TOKEN en FadeHost.');
  process.exit(1);
}

client.login(TOKEN);


    