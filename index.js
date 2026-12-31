// ==========================================
// BIUTER JR - SISTEMA PRINCIPAL
// ==========================================

const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  PermissionsBitField
} = require('discord.js');

const fs = require('node:fs');
const path = require('node:path');

// ==========================================
// CONFIGURACIÓN
// ==========================================

const PREFIX = '-';
const TOKEN = process.env.DISCORD_TOKEN;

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

const warningsPath = path.join(__dirname, 'warnings.json');
const kissesPath = path.join(__dirname, 'kiss-counts.json');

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
const kissCounts = loadJSON(kissesPath);

// ==========================================
// EMBEDS Y RESPUESTAS
// ==========================================

function makeEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'Biuter JR • Sistema de administración' })
    .setTimestamp();
}

async function respond(message, embed) {
  return message.reply({ embeds: [embed] });
}

async function fail(message, description) {
  return respond(
    message,
    makeEmbed('❌ NO SE PUDO REALIZAR', description)
      .setColor(0xED4245)
  );
}

function getReason(args, start = 1) {
  return args.slice(start).join(' ').trim() || 'Sin razón especificada';
}

function getDuration(input) {
  if (!input) return null;

  const match = input.match(/^(\d+)(s|m|h|d)$/i);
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

  if (!Number.isSafeInteger(duration)) return null;
  if (duration < 1000 || duration > 2419200000) return null;

  return duration;
}

// ==========================================
// PERMISOS
// ==========================================

function checkModeration(message, permission) {
  if (!message.member.permissions.has(permission)) {
    fail(message, 'No tienes permiso para utilizar este comando.');
    return false;
  }

  if (!message.guild.members.me.permissions.has(permission)) {
    fail(message, 'Biuter JR no tiene el permiso necesario.');
    return false;
  }

  return true;
}

async function sendDM(member, embed) {
  try {
    await member.send({ embeds: [embed] });
    return true;
  } catch {
    return false;
  }
}

// ==========================================
// EVENTO READY
// ==========================================

client.once('ready', () => {
  console.log(`Biuter JR conectado como ${client.user.tag}`);

  client.user.setPresence({
    activities: [{ name: 'Administrando el servidor', type: 0 }],
    status: 'online'
  });
});

// ==========================================
// EVENTO DE MENSAJES
// ==========================================

client.on('messageCreate', async message => {
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift()?.toLowerCase();

  if (!command) return;

  try {
      // ==========================================
    // AYUDA
    // ==========================================

    if (command === 'help' || command === 'ayuda') {
      const embed = makeEmbed(
        '🤖 BIUTER JR • COMANDOS',
        '**MODERACIÓN**\n' +
        '`-warn` `-warnings` `-clearwarnings`\n' +
        '`-timeout` `-untimeout` `-kick` `-ban` `-unban`\n\n' +
        '**ADMINISTRACIÓN**\n' +
        '`-clear` `-lock` `-unlock` `-slowmode`\n' +
        '`-roleadd` `-roleremove`\n\n' +
        '**INFORMACIÓN**\n' +
        '`-userinfo` `-serverinfo` `-avatar`\n\n' +
        '**DIVERSIÓN**\n' +
        '`-poll` `-8ball` `-dado` `-coinflip` `-sorteo` `-kiss`'
      );

      return respond(message, embed);
    }

    // ==========================================
    // WARN
    // ==========================================

    if (command === 'warn') {
      if (!checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      const reason = getReason(args, 1);

      if (!member) return fail(message, 'Menciona al usuario.');
      if (member.id === message.author.id) return fail(message, 'No puedes advertirte a ti mismo.');

      const list = warnings[member.id] || [];

      list.push({
        reason,
        moderator: message.author.tag,
        date: new Date().toISOString()
      });

      warnings[member.id] = list;
      saveJSON(warningsPath, warnings);

      await sendDM(member, makeEmbed(
        '⚠️ Has recibido una advertencia',
        `Servidor: **${message.guild.name}**\nRazón: **${reason}**`
      ));

      return respond(message, makeEmbed(
        '⚠️ ADVERTENCIA REGISTRADA',
        `Usuario: ${member}\nRazón: **${reason}**\nTotal de advertencias: **${list.length}**`
      ));
    }

    // ==========================================
    // WARNINGS
    // ==========================================

    if (command === 'warnings') {
      if (!checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona al usuario.');

      const list = warnings[member.id] || [];

      if (!list.length) {
        return respond(message, makeEmbed(
          '📋 ADVERTENCIAS',
          `${member} no tiene advertencias.`
        ));
      }

      const description = list.map((warning, index) =>
        `**${index + 1}.** ${warning.reason}\nModerador: ${warning.moderator}`
      ).join('\n\n');

      return respond(message, makeEmbed(
        `📋 ADVERTENCIAS DE ${member.user.username}`,
        description
      ));
    }

    // ==========================================
    // CLEAR WARNINGS
    // ==========================================

    if (command === 'clearwarnings') {
      if (!checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona al usuario.');

      delete warnings[member.id];
      saveJSON(warningsPath, warnings);

      return respond(message, makeEmbed(
        '🧹 ADVERTENCIAS ELIMINADAS',
        `Se eliminaron las advertencias de ${member}.`
      ));
    }

    // ==========================================
    // TIMEOUT
    // ==========================================

    if (command === 'timeout') {
      if (!checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      const duration = getDuration(args[1]);
      const reason = getReason(args, 2);

      if (!member) return fail(message, 'Menciona al usuario.');
      if (!duration) return fail(message, 'Ejemplo: `-timeout @usuario 10m razón`.');
      if (!member.moderatable) return fail(message, 'No puedo aplicar timeout a ese usuario.');

      await member.timeout(duration, reason);

      await sendDM(member, makeEmbed(
        '🔇 HAS RECIBIDO UN TIMEOUT',
        `Servidor: **${message.guild.name}**\nDuración: **${args[1]}**\nRazón: **${reason}**`
      ));

      return respond(message, makeEmbed(
        '🔇 TIMEOUT APLICADO',
        `Usuario: ${member}\nDuración: **${args[1]}**\nRazón: **${reason}**`
      ));
    }

    // ==========================================
    // UNTIMEOUT
    // ==========================================

    if (command === 'untimeout') {
      if (!checkModeration(message, PermissionsBitField.Flags.ModerateMembers)) return;

      const member = message.mentions.members.first();
      if (!member) return fail(message, 'Menciona al usuario.');
      if (!member.moderatable) return fail(message, 'No puedo quitarle el timeout.');

      await member.timeout(null);

      await sendDM(member, makeEmbed(
        '🔊 TIMEOUT RETIRADO',
        `Tu timeout en **${message.guild.name}** fue retirado.`
      ));

      return respond(message, makeEmbed(
        '🔊 TIMEOUT RETIRADO',
        `Se retiró el timeout de ${member}.`
      ));
    }

    // ==========================================
    // KICK
    // ==========================================

    if (command === 'kick') {
      if (!checkModeration(message, PermissionsBitField.Flags.KickMembers)) return;

      const member = message.mentions.members.first();
      const reason = getReason(args, 1);

      if (!member) return fail(message, 'Menciona al usuario.');
      if (!member.kickable) return fail(message, 'No puedo expulsar a ese usuario.');

      await sendDM(member, makeEmbed(
        '👢 HAS SIDO EXPULSADO',
        `Servidor: **${message.guild.name}**\nRazón: **${reason}**`
      ));

      await member.kick(reason);

      return respond(message, makeEmbed(
        '👢 USUARIO EXPULSADO',
        `Usuario: **${member.user.tag}**\nRazón: **${reason}**`
      ));
    }

    // ==========================================
    // BAN
    // ==========================================

    if (command === 'ban') {
      if (!checkModeration(message, PermissionsBitField.Flags.BanMembers)) return;

      const member = message.mentions.members.first();
      const reason = getReason(args, 1);

      if (!member) return fail(message, 'Menciona al usuario.');
      if (!member.bannable) return fail(message, 'No puedo banear a ese usuario.');

      await sendDM(member, makeEmbed(
        '🔨 HAS SIDO BANEADO',
        `Servidor: **${message.guild.name}**\nRazón: **${reason}**`
      ));

      await member.ban({ reason });

      return respond(message, makeEmbed(
        '🔨 USUARIO BANEADO',
        `Usuario: **${member.user.tag}**\nRazón: **${reason}**`
      ));
    }

    // ==========================================
    // UNBAN
    // ==========================================

    if (command === 'unban') {
      if (!checkModeration(message, PermissionsBitField.Flags.BanMembers)) return;

      const userId = args[0]?.replace(/[<@!>]/g, '');

      if (!userId || !/^\d{17,20}$/.test(userId)) {
        return fail(message, 'Escribe un ID de usuario válido.');
      }

      await message.guild.members.unban(userId);

      return respond(message, makeEmbed(
        '🔓 B ANEO RETIRADO',
        `Se retiró el baneo del usuario con ID **${userId}**.`
      ));
    }

    // ==========================================
    // CLEAR
    // ==========================================

    if (command === 'clear') {
      if (!checkModeration(message, PermissionsBitField.Flags.ManageMessages)) return;

      const amount = Number(args[0]);

      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        return fail(message, 'Indica una cantidad entre 1 y 100.');
      }

      const deleted = await message.channel.bulkDelete(amount, true);

      const confirmation = await message.channel.send({
        embeds: [makeEmbed(
          '🧹 MENSAJES ELIMINADOS',
          `Se eliminaron **${deleted.size} mensajes**.`
        )]
      });

      setTimeout(() => confirmation.delete().catch(() => {}), 5000);
      return;
    }

    // ==========================================
    // LOCK
    // ==========================================

    if (command === 'lock') {
      if (!checkModeration(message, PermissionsBitField.Flags.ManageChannels)) return;

      await message.channel.permissionOverwrites.edit(
        message.guild.roles.everyone,
        { SendMessages: false }
      );

      return respond(message, makeEmbed(
        '🔒 CANAL BLOQUEADO',
        'El canal ha sido bloqueado.'
      ));
    }

    // ==========================================
    // UNLOCK
    // ==========================================

    if (command === 'unlock') {
      if (!checkModeration(message, PermissionsBitField.Flags.ManageChannels)) return;

      await message.channel.permissionOverwrites.edit(
        message.guild.roles.everyone,
        { SendMessages: null }
      );

      return respond(message, makeEmbed(
        '🔓 CANAL DESBLOQUEADO',
        'El canal ha sido desbloqueado.'
      ));
    }

    // ==========================================
    // SLOWMODE
    // ==========================================

    if (command === 'slowmode') {
      if (!checkModeration(message, PermissionsBitField.Flags.ManageChannels)) return;

      const seconds = Number(args[0]);

      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600) {
        return fail(message, 'Usa un número entre 0 y 21600 segundos.');
      }

      await message.channel.setRateLimitPerUser(seconds);

      return respond(message, makeEmbed(
        '⏱️ MODO LENTO ACTUALIZADO',
        `Tiempo: **${seconds} segundos**.`
      ));
    }    // ==========================================
    // GESTIÓN DE ROLES
    // ==========================================

    if (command === 'roleadd' || command === 'roleremove') {
      if (!checkModeration(message, PermissionsBitField.Flags.ManageRoles)) return;

      const member = message.mentions.members.first();
      const role = message.mentions.roles.first();

      if (!member || !role) {
        return fail(message, 'Uso: `-roleadd @usuario @rol`');
      }

      if (!role.editable) {
        return fail(message, 'No puedo administrar ese rol por la jerarquía.');
      }

      if (command === 'roleadd') {
        await member.roles.add(role);
      } else {
        await member.roles.remove(role);
      }

      return respond(message, makeEmbed(
        '⚙️ ROLES ACTUALIZADOS',
        `Usuario: ${member}\nRol: ${role}\nAcción: **${command === 'roleadd' ? 'Añadido' : 'Retirado'}**`
      ));
    }

    // ==========================================
    // INFORMACIÓN DE USUARIO
    // ==========================================

    if (command === 'userinfo') {
      const member = message.mentions.members.first() || message.member;

      const embed = makeEmbed(
        '👤 INFORMACIÓN DEL USUARIO',
        `**Usuario:** ${member.user.tag}\n` +
        `**ID:** ${member.id}\n` +
        `**Cuenta creada:** <t:${Math.floor(member.user.createdTimestamp / 1000)}:D>\n` +
        `**Entró al servidor:** ${member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : 'Desconocido'}\n` +
        `**Apodo:** ${member.nickname || 'Ninguno'}`
      ).setThumbnail(member.user.displayAvatarURL());

      return respond(message, embed);
    }

    // ==========================================
    // INFORMACIÓN DEL SERVIDOR
    // ==========================================

    if (command === 'serverinfo') {
      const guild = message.guild;

      const embed = makeEmbed(
        '🏰 INFORMACIÓN DEL SERVIDOR',
        `**Nombre:** ${guild.name}\n` +
        `**ID:** ${guild.id}\n` +
        `**Miembros:** ${guild.memberCount}\n` +
        `**Canales:** ${guild.channels.cache.size}\n` +
        `**Roles:** ${guild.roles.cache.size}\n` +
        `**Creado:** <t:${Math.floor(guild.createdTimestamp / 1000)}:D>`
      );

      if (guild.iconURL()) {
        embed.setThumbnail(guild.iconURL());
      }

      return respond(message, embed);
    }

    // ==========================================
    // AVATAR
    // ==========================================

    if (command === 'avatar') {
      const user = message.mentions.users.first() || message.author;

      const avatar = user.displayAvatarURL({
        size: 1024,
        extension: 'png'
      });

      const embed = makeEmbed(
        '🖼️ AVATAR',
        `[Abrir imagen](${avatar})`
      ).setImage(avatar);

      return respond(message, embed);
    }

    // ==========================================
    // ENCUESTAS
    // ==========================================

    if (command === 'poll') {
      const question = args.join(' ');

      if (!question) {
        return fail(message, 'Escribe una pregunta para la encuesta.');
      }

      const poll = await message.channel.send({
        embeds: [
          makeEmbed('📊 ENCUESTA', question)
        ]
      });

      await poll.react('👍');
      await poll.react('👎');

      return;
    }

    // ==========================================
    // BOLA MÁGICA
    // ==========================================

    if (command === '8ball') {
      if (!args.length) return fail(message, 'Haz una pregunta.');

      const answers = [
        'Sí, definitivamente.',
        'No lo creo.',
        'Puede ser.',
        'Es muy probable.',
        'No cuentes con ello.',
        'Inténtalo más tarde.',
        'Todo apunta a que sí.'
      ];

      const answer = answers[Math.floor(Math.random() * answers.length)];

      return respond(message, makeEmbed(
        '🎱 BOLA MÁGICA',
        `**Pregunta:** ${args.join(' ')}\n\n**Respuesta:** ${answer}`
      ));
    }

    // ==========================================
    // DADO
    // ==========================================

    if (command === 'dado') {
      const number = Math.floor(Math.random() * 6) + 1;

      return respond(message, makeEmbed(
        '🎲 LANZAMIENTO DE DADO',
        `Ha salido el número **${number}**.`
      ));
    }

    // ==========================================
    // MONEDA
    // ==========================================

    if (command === 'coinflip') {
      const result = Math.random() < 0.5 ? 'Cara' : 'Cruz';

      return respond(message, makeEmbed(
        '🪙 LANZAMIENTO DE MONEDA',
        `Resultado: **${result}**.`
      ));
    }

    // ==========================================
    // SORTEO
    // ==========================================

    if (command === 'sorteo') {
      const participants = message.mentions.users.filter(
        user => !user.bot
      );

      if (participants.size < 2) {
        return fail(message, 'Menciona al menos a dos participantes.');
      }

      const winner = participants.random();

      return respond(message, makeEmbed(
        '🎉 GANADOR DEL SORTEO',
        `¡Felicidades ${winner}!\nHas ganado el sorteo.`
      ));
    }

    // ==========================================
    // KISS
    // ==========================================

    if (command === 'kiss') {
      let target = message.mentions.members.first();

      if (!target && message.reference) {
        const replied = await message.channel.messages.fetch(
          message.reference.messageId
        ).catch(() => null);

        if (replied) {
          target = await message.guild.members.fetch(
            replied.author.id
          ).catch(() => null);
        }
      }

      if (!target) {
        return fail(message, 'Menciona a alguien o responde a su mensaje.');
      }

      if (target.id === message.author.id) {
        return fail(message, 'No puedes usar este comando contigo mismo.');
      }

      if (target.user.bot) {
        return fail(message, 'No puedes usar este comando con un bot.');
      }

      const pairKey = [
        message.guild.id,
        message.author.id,
        target.id
      ].sort().join('-');

      kissCounts[pairKey] = (kissCounts[pairKey] || 0) + 1;

      saveJSON(kissesPath, kissCounts);

      return message.reply({
        content:
          `**${message.author} ha besado a ${target}.**\n\n` +
          `Llevan **${kissCounts[pairKey]} ${kissCounts[pairKey] === 1 ? 'beso' : 'besos'}**.`,
        embeds: [
          {
            image: {
              url: 'https://media1.tenor.com/m/WpPXivxLqC8AAAAd/anime-kiss.gif'
            }
          }
        ]
      });
    }

  } catch (error) {
    console.error('Error ejecutando comando:', error);

    return message.reply({
      embeds: [
        makeEmbed(
          '❌ ERROR',
          'No se pudo ejecutar el comando. Revisa los permisos del bot.'
        ).setColor(0xED4245)
      ]
    }).catch(() => {});
  }
});

// ==========================================
// INICIO DEL BOT
// ==========================================

if (!TOKEN) {
  console.error('Falta configurar DISCORD_TOKEN en FadeHost.');
  process.exit(1);
}

client.login(TOKEN);