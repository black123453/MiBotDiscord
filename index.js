const {
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  EmbedBuilder
} = require('discord.js');

const fs = require('node:fs');
const PREFIX = '-';
const TOKEN = process.env.DISCORD_TOKEN;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ]
});

const COLORS = {
  main: 0x5865F2,
  success: 0x57F287,
  warning: 0xFEE75C,
  danger: 0xED4245
};

let warnings = {};

try {
  if (fs.existsSync('./warnings.json')) {
    warnings = JSON.parse(fs.readFileSync('./warnings.json', 'utf8'));
  }
} catch (error) {
  console.error('Error leyendo advertencias:', error);
}

function saveWarnings() {
  fs.writeFileSync('./warnings.json', JSON.stringify(warnings, null, 2));
}

function makeEmbed(title, description, color = COLORS.main) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'Biuter JR • Sistema de administración' })
    .setTimestamp();
}

function respond(message, title, description, color = COLORS.main) {
  return message.reply({
    embeds: [makeEmbed(title, description, color)]
  });
}

function fail(message, description) {
  return respond(message, '⚠️ ACCIÓN NO COMPLETADA', description, COLORS.danger);
}

function getTarget(message) {
  return message.mentions.members.first();
}

function getReason(args, start) {
  return args.slice(start).join(' ') || 'Sin razón especificada';
}

function getDuration(value) {
  const match = /^(\d+)(s|m|h|d)$/i.exec(value || '');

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

function checkPermission(message, permission) {
  return message.member.permissions.has(permission);
}

function checkModeration(message, target, permission) {
  const bot = message.guild.members.me;

  if (!target) return 'Debes mencionar a un usuario.';
  if (target.id === message.author.id) return 'No puedes sancionarte a ti mismo.';
  if (target.id === client.user.id) return 'No puedes sancionar al bot.';
  if (target.id === message.guild.ownerId) return 'No puedes sancionar al propietario.';

  if (!checkPermission(message, permission)) {
    return 'No tienes el permiso necesario.';
  }

  if (!bot.permissions.has(permission)) {
    return 'A Biuter JR le falta el permiso necesario.';
  }

  if (
    message.author.id !== message.guild.ownerId &&
    target.roles.highest.position >= message.member.roles.highest.position
  ) {
    return 'Tu rol debe estar por encima del usuario.';
  }

  if (target.roles.highest.position >= bot.roles.highest.position) {
    return 'El rol de Biuter JR debe estar por encima del usuario.';
  }

  return null;
}

async function sendDM(user, guild, title, reason, extra = '') {
  try {
    await user.send({
      embeds: [
        makeEmbed(
          `📩 ${title} • ${guild.name}`,
          `**Motivo:** ${reason}${extra ? `\n**Duración:** ${extra}` : ''}`,
          COLORS.danger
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
  if (!message.guild || message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = (args.shift() || '').toLowerCase();
  const target = getTarget(message);

  try {

    if (command === 'help' || command === 'ayuda') {
      const help = makeEmbed(
        '🤖 BIUTER JR • COMANDOS',
        'Centro de ayuda y administración.'
      ).addFields(
        {
          name: '🛡️ MODERACIÓN',
          value: '`-warn` `-warnings` `-clearwarnings`\n`-timeout` `-untimeout` `-kick` `-ban` `-unban`'
        },
        {
          name: '🔧 ADMINISTRACIÓN',
          value: '`-clear` `-lock` `-unlock` `-slowmode`\n`-roleadd` `-roleremove`'
        },
        {
          name: '🔎 INFORMACIÓN',
          value: '`-userinfo` `-serverinfo` `-avatar`'
        },
        {
          name: '🎉 DIVERSIÓN',
          value: '`-poll` `-8ball` `-dado` `-coinflip` `-sorteo`'
        }
      );

      return message.reply({ embeds: [help] });
    }    // ==============================
    // MODERACIÓN
    // ==============================

    if (command === 'warn') {
      if (!checkModeration(message, 'ModerateMembers')) return;

      const user = message.mentions.members.first();
      const reason = getReason(args, 1);

      if (!user) return fail(message, 'Debes mencionar a un usuario.');
      if (!reason) return fail(message, 'Escribe la razón de la advertencia.');
      if (user.id === message.author.id) return fail(message, 'No puedes advertirte a ti mismo.');
      if (user.id === client.user.id) return fail(message, 'No puedes advertirme.');

      const list = warnings.get(user.id) || [];
      list.push({
        reason,
        moderator: message.author.tag,
        date: new Date().toISOString()
      });

      warnings.set(user.id, list);
      saveWarnings();

      await sendDM(user, makeEmbed(
        '⚠️ Has recibido una advertencia',
        `Servidor: **${message.guild.name}**\nModerador: **${message.author.tag}**\nRazón: **${reason}**`
      ));

      return respond(message, makeEmbed(
        '⚠️ ADVERTENCIA REGISTRADA',
        `Usuario: ${user}\nModerador: ${message.author}\nRazón: ${reason}\nTotal de advertencias: **${list.length}**`
      ));
    }

    if (command === 'warnings') {
      if (!checkModeration(message, 'ModerateMembers')) return;

      const user = message.mentions.members.first();
      if (!user) return fail(message, 'Menciona al usuario.');

      const list = warnings.get(user.id) || [];

      if (!list.length) {
        return respond(message, makeEmbed(
          '📋 REGISTRO DE ADVERTENCIAS',
          `${user} no tiene advertencias registradas.`
        ));
      }

      const description = list.map((w, i) =>
        `**${i + 1}.** ${w.reason}\nModerador: ${w.moderator}`
      ).join('\n\n');

      return respond(message, makeEmbed(
        `📋 ADVERTENCIAS DE ${user.user.username}`,
        description
      ));
    }

    if (command === 'clearwarnings') {
      if (!checkModeration(message, 'ModerateMembers')) return;

      const user = message.mentions.members.first();
      if (!user) return fail(message, 'Menciona al usuario.');

      warnings.delete(user.id);
      saveWarnings();

      return respond(message, makeEmbed(
        '🧹 ADVERTENCIAS ELIMINADAS',
        `Se limpiaron las advertencias de ${user}.`
      ));
    }

    if (command === 'timeout') {
      if (!checkModeration(message, 'ModerateMembers')) return;

      const user = message.mentions.members.first();
      const duration = getDuration(args[1]);
      const reason = getReason(args, 2);

      if (!user) return fail(message, 'Menciona al usuario.');
      if (!duration) return fail(message, 'Tiempo inválido. Ejemplo: `-timeout @usuario 10m razón`.');
      if (!reason) return fail(message, 'Escribe la razón.');
      if (!user.moderatable) return fail(message, 'No puedo aplicar timeout a ese usuario.');

      await user.timeout(duration, reason);

      await sendDM(user, makeEmbed(
        '🔇 Has recibido un timeout',
        `Servidor: **${message.guild.name}**\nDuración: **${args[1]}**\nRazón: **${reason}**`
      ));

      return respond(message, makeEmbed(
        '🔇 TIMEOUT APLICADO',
        `Usuario: ${user}\nDuración: **${args[1]}**\nRazón: **${reason}**`
      ));
    }

    if (command === 'untimeout') {
      if (!checkModeration(message, 'ModerateMembers')) return;

      const user = message.mentions.members.first();
      if (!user) return fail(message, 'Menciona al usuario.');
      if (!user.moderatable) return fail(message, 'No puedo quitar el timeout a ese usuario.');

      await user.timeout(null);

      await sendDM(user, makeEmbed(
        '🔊 Timeout retirado',
        `El timeout que tenías en **${message.guild.name}** fue retirado.`
      ));

      return respond(message, makeEmbed(
        '🔊 TIMEOUT RETIRADO',
        `Se retiró el timeout de ${user}.`
      ));
    }

    if (command === 'kick') {
      if (!checkModeration(message, 'KickMembers')) return;

      const user = message.mentions.members.first();
      const reason = getReason(args, 1);

      if (!user) return fail(message, 'Menciona al usuario.');
      if (!reason) return fail(message, 'Escribe la razón.');
      if (!user.kickable) return fail(message, 'No puedo expulsar a ese usuario.');

      await sendDM(user, makeEmbed(
        '👢 Has sido expulsado',
        `Servidor: **${message.guild.name}**\nRazón: **${reason}**`
      ));

      await user.kick(reason);

      return respond(message, makeEmbed(
        '👢 USUARIO EXPULSADO',
        `Usuario: **${user.user.tag}**\nRazón: **${reason}**`
      ));
    }

    if (command === 'ban') {
      if (!checkModeration(message, 'BanMembers')) return;

      const user = message.mentions.members.first();
      const reason = getReason(args, 1);

      if (!user) return fail(message, 'Menciona al usuario.');
      if (!reason) return fail(message, 'Escribe la razón.');
      if (!user.bannable) return fail(message, 'No puedo banear a ese usuario.');

      await sendDM(user, makeEmbed(
        '🔨 Has sido baneado',
        `Servidor: **${message.guild.name}**\nRazón: **${reason}**`
      ));

      await user.ban({ reason });

      return respond(message, makeEmbed(
        '🔨 USUARIO BANEADO',
        `Usuario: **${user.user.tag}**\nRazón: **${reason}**`
      ));
    }

    if (command === 'unban') {
      if (!checkModeration(message, 'BanMembers')) return;

      const userId = args[0]?.replace(/[<@!>]/g, '');
      if (!userId || !/^\d{17,20}$/.test(userId)) {
        return fail(message, 'Escribe el ID del usuario. Ejemplo: `-unban 123456789012345678`.');
      }

      try {
        const user = await client.users.fetch(userId);
        await message.guild.members.unban(userId);

        await sendDM(user, makeEmbed(
          '🔓 Baneo retirado',
          `Tu baneo en **${message.guild.name}** fue retirado.`
        ));

        return respond(message, makeEmbed(
          '🔓 BANE0 RETIRADO',
          `Se retiró el baneo de **${user.tag}**.`
        ));
      } catch {
        return fail(message, 'No se pudo retirar el baneo. Comprueba el ID.');
      }
    }    // ==============================
    // ADMINISTRACIÓN
    // ==============================

    if (command === 'clear') {
      if (!checkModeration(message, 'ManageMessages')) return;

      const amount = Number(args[0]);

      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        return fail(message, 'Indica una cantidad del 1 al 100.');
      }

      const deleted = await message.channel.bulkDelete(amount, true);

      return respond(message, makeEmbed(
        '🧹 MENSAJES ELIMINADOS',
        `Se eliminaron **${deleted.size} mensajes**.`
      ));
    }

    if (command === 'lock') {
      if (!checkModeration(message, 'ManageChannels')) return;

      await message.channel.permissionOverwrites.edit(
        message.guild.roles.everyone,
        { SendMessages: false }
      );

      return respond(message, makeEmbed(
        '🔒 CANAL BLOQUEADO',
        'El canal ha sido bloqueado correctamente.'
      ));
    }

    if (command === 'unlock') {
      if (!checkModeration(message, 'ManageChannels')) return;

      await message.channel.permissionOverwrites.edit(
        message.guild.roles.everyone,
        { SendMessages: null }
      );

      return respond(message, makeEmbed(
        '🔓 CANAL DESBLOQUEADO',
        'El canal vuelve a estar disponible.'
      ));
    }

    if (command === 'slowmode') {
      if (!checkModeration(message, 'ManageChannels')) return;

      const seconds = Number(args[0]);

      if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600) {
        return fail(message, 'Usa un número entre 0 y 21600 segundos.');
      }

      await message.channel.setRateLimitPerUser(seconds);

      return respond(message, makeEmbed(
        '⏱️ MODO LENTO ACTUALIZADO',
        `Tiempo establecido: **${seconds} segundos**.`
      ));
    }

    if (command === 'roleadd' || command === 'roleremove') {
      if (!checkModeration(message, 'ManageRoles')) return;

      const member = message.mentions.members.first();
      const role = message.mentions.roles.first();

      if (!member || !role) {
        return fail(message, 'Uso: `-roleadd @usuario @rol`');
      }

      if (!role.editable) {
        return fail(message, 'No puedo administrar ese rol. Revisa la jerarquía.');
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

    // ==============================
    // INFORMACIÓN
    // ==============================

    if (command === 'userinfo') {
      const member = message.mentions.members.first() || message.member;

      const embed = makeEmbed(
        '👤 INFORMACIÓN DEL USUARIO',
        `**Usuario:** ${member.user.tag}\n**ID:** ${member.id}\n**Cuenta creada:** <t:${Math.floor(member.user.createdTimestamp / 1000)}:D>\n**Entró al servidor:** ${member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : 'Desconocido'}\n**Apodo:** ${member.nickname || 'Ninguno'}`
      ).setThumbnail(member.user.displayAvatarURL());

      return respond(message, embed);
    }

    if (command === 'serverinfo') {
      const guild = message.guild;

      const embed = makeEmbed(
        '🏰 INFORMACIÓN DEL SERVIDOR',
        `**Nombre:** ${guild.name}\n**ID:** ${guild.id}\n**Miembros:** ${guild.memberCount}\n**Canales:** ${guild.channels.cache.size}\n**Roles:** ${guild.roles.cache.size}\n**Creado:** <t:${Math.floor(guild.createdTimestamp / 1000)}:D>`
      );

      if (guild.iconURL()) embed.setThumbnail(guild.iconURL());

      return respond(message, embed);
    }

    if (command === 'avatar') {
      const user = message.mentions.users.first() || message.author;

      const embed = makeEmbed(
        '🖼️ AVATAR',
        `[Abrir imagen](${user.displayAvatarURL({ size: 1024 })})`
      ).setImage(user.displayAvatarURL({ size: 1024 }));

      return respond(message, embed);
    }

    // ==============================
    // DIVERSIÓN
    // ==============================

    if (command === 'poll') {
      const question = args.join(' ');

      if (!question) {
        return fail(message, 'Escribe una pregunta. Ejemplo: `-poll ¿Les gusta el servidor?`');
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

      return respond(message, makeEmbed(
        '🎱 BOLA MÁGICA',
        `Pregunta: **${args.join(' ')}**\n\nRespuesta: **${answers[Math.floor(Math.random() * answers.length)]}**`
      ));
    }

    if (command === 'dado') {
      const number = Math.floor(Math.random() * 6) + 1;

      return respond(message, makeEmbed(
        '🎲 LANZAMIENTO DE DADO',
        `Ha salido el número **${number}**.`
      ));
    }

    if (command === 'coinflip') {
      const result = Math.random() < 0.5 ? '🪙 Cara' : '🪙 Cruz';

      return respond(message, makeEmbed(
        '🪙 LANZAMIENTO DE MONEDA',
        `Resultado: **${result}**`
      ));
    }

    if (command === 'sorteo') {
      const participants = message.mentions.users;

      if (participants.size < 2) {
        return fail(message, 'Menciona al menos a dos participantes.');
      }

      const winner = participants.random();

      return respond(message, makeEmbed(
        '🎉 GANADOR DEL SORTEO',
        `¡Felicidades ${winner}!\nHas ganado el sorteo.`
      ));
    }

  } catch (error) {
    console.error('Error en comando:', error);

    return message.reply({
      embeds: [
        makeEmbed(
          '❌ ERROR',
          'Ocurrió un problema al ejecutar el comando. Revisa los permisos y la configuración.'
        )
      ]
    }).catch(() => {});
  }
});

client.login(process.env.DISCORD_TOKEN);
  
