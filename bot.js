const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const axios = require('axios');
const fs = require('fs');
require('dotenv').config();

const discord = new Client({ intents: [GatewayIntentBits.Guilds] });

const TWITTER_ACCOUNTS = (process.env.TWITTER_ACCOUNTS_TO_TRACK || 'sezorock').split(',').map(a => a.trim());
const CHECK_INTERVAL = parseInt(process.env.CHECK_INTERVAL || '5') * 60 * 1000;
const DISCORD_CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;

const NITTER_SERVERS = [
  'https://nitter.poast.org',
  'https://nitter.net',
  'https://x.nitter.network',
  'https://nitter.1d4.us'
];

let currentServerIndex = 0;

// Son tweet ID'lerini dosyada sakla
const DATA_FILE = 'lastTweets.json';

function loadLastTweets() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (error) {
    console.log('Yeni veri dosyası oluşturuluyor...');
  }
  return {};
}

function saveLastTweets(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

let lastTweetIds = loadLastTweets();

discord.on('ready', () => {
  console.log(`✅ Discord Bot Logged in as ${discord.user.tag}`);
  console.log(`📱 Takip Edilen Hesaplar: ${TWITTER_ACCOUNTS.join(', ')}`);
  console.log(`⏱️  Check Interval: ${process.env.CHECK_INTERVAL} dakika`);
  console.log(`🔔 Discord Channel ID: ${DISCORD_CHANNEL_ID}`);
  console.log(`📁 Son Tweet ID'leri yüklendi`);
  
  monitorTwitter();
  setInterval(monitorTwitter, CHECK_INTERVAL);
});

async function monitorTwitter() {
  try {
    console.log(`\n🔍 Twitter kontrol ediliyor... ${new Date().toLocaleString('tr-TR')}`);
    
    for (const account of TWITTER_ACCOUNTS) {
      await checkAccountTweets(account);
    }
  } catch (error) {
    console.error('❌ Monitoring Error:', error.message);
  }
}

async function checkAccountTweets(account) {
  try {
    console.log(`📥 Kontrol ediliyor: @${account}`);

    let response;
    let lastError;

    for (let i = 0; i < NITTER_SERVERS.length; i++) {
      try {
        const server = NITTER_SERVERS[currentServerIndex % NITTER_SERVERS.length];
        currentServerIndex++;

        response = await axios.get(`${server}/${account}/rss`, {
          timeout: 20000,
          headers: {
            'User-Agent': 'Mozilla/5.0'
          }
        });

        console.log(`  ✅ Sunucu: ${server}`);
        break;
      } catch (error) {
        lastError = error;
        continue;
      }
    }

    if (!response) {
      console.error(`  ❌ Hata: ${lastError.message}`);
      return;
    }

    const tweetMatches = response.data.match(/<item>[\s\S]*?<\/item>/g) || [];
    
    if (tweetMatches.length === 0) {
      console.log(`  📭 Tweet yok`);
      return;
    }

    const tweets = tweetMatches.map(item => {
      const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/);
      const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/);
      const descMatch = item.match(/<description>([\s\S]*?)<\/description>/);
      const dateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/);

      return {
        title: titleMatch ? titleMatch[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>') : '',
        link: linkMatch ? linkMatch[1] : '',
        description: descMatch ? descMatch[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>/g, '') : '',
        date: dateMatch ? dateMatch[1] : new Date().toISOString(),
        id: linkMatch ? linkMatch[1].split('/').pop() : Date.now().toString()
      };
    }).reverse(); // En eski tweet önce

    // İlk kez çalışıyorsa sadece en son tweet ID'sini kaydet
    if (!lastTweetIds[account]) {
      lastTweetIds[account] = tweets[tweets.length - 1].id;
      saveLastTweets(lastTweetIds);
      console.log(`  ✅ Başlangıç: En son tweet kaydedildi (eski tweetler gösterilmeyecek)`);
      return;
    }

    // Sadece YENİ tweetleri bul
    const newTweets = tweets.filter(tweet => tweet.id !== lastTweetIds[account]);

    if (newTweets.length === 0) {
      console.log(`  ✅ Yeni tweet yok`);
      return;
    }

    console.log(`  🆕 ${newTweets.length} yeni tweet bulundu!`);

    const channel = discord.channels.cache.get(DISCORD_CHANNEL_ID);
    if (!channel) {
      console.error(`❌ Discord Kanal bulunamadı`);
      return;
    }

    // Sadece en yeni tweeti gönder (spam olmasın)
    const latestNewTweet = newTweets[newTweets.length - 1];
    sendTweetToDiscord(latestNewTweet, account, channel);

    // Son tweet ID'sini güncelle
    lastTweetIds[account] = tweets[tweets.length - 1].id;
    saveLastTweets(lastTweetIds);

  } catch (error) {
    console.error(`❌ Hata (@${account}):`, error.message);
  }
}

function sendTweetToDiscord(tweet, account, channel) {
  const embed = new EmbedBuilder()
    .setColor(0x1DA1F2)
    .setTitle(`📝 @${account}`)
    .setDescription(tweet.description.substring(0, 2000))
    .setURL(tweet.link)
    .setFooter({ text: '🐦 Twitter Monitor Bot' })
    .setTimestamp(new Date(tweet.date));

  channel.send({ embeds: [embed] }).catch(error => {
    console.error('❌ Discord mesaj hatası:', error.message);
  });

  console.log(`  ✨ Discord'a gönderildi (1 kere)`);
}

discord.login(process.env.DISCORD_BOT_TOKEN);

process.on('SIGINT', () => {
  console.log('\n👋 Bot kapatılıyor...');
  discord.destroy();
  process.exit(0);
});
