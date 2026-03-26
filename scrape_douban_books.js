const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');

const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

class DoubanBookScraper {
    constructor(username) {
        this.username = username;
        this.baseURL = 'https://book.douban.com';
    }

    async fetchPage(url, retries = 3) {
        for (let i = 0; i < retries; i++) {
            try {
                const response = await axios.get(url, {
                    headers: {
                        'User-Agent': USER_AGENT,
                        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
                        'Accept-Encoding': 'gzip, deflate, br',
                        'Referer': 'https://book.douban.com/',
                        'DNT': '1',
                        'Connection': 'keep-alive',
                        'Upgrade-Insecure-Requests': '1',
                        'Sec-Fetch-Dest': 'document',
                        'Sec-Fetch-Mode': 'navigate',
                        'Sec-Fetch-Site': 'same-origin',
                        'Sec-Fetch-User': '?1',
                        'Cache-Control': 'max-age=0',
                    },
                    timeout: 30000
                });
                await this.sleep(3000); // Increased rate limiting
                return response.data;
            } catch (error) {
                if (error.response && error.response.status === 403) {
                    console.log(`Got 403 error, waiting 10 seconds before retry ${i + 1}/${retries}...`);
                    await this.sleep(10000);
                    continue;
                }
                console.error(`Error fetching ${url}:`, error.message);
                return null;
            }
        }
        console.error(`Failed to fetch ${url} after ${retries} retries`);
        return null;
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    extractBookInfo(bookItem) {
        try {
            const $ = cheerio.load(bookItem);
            
            // Title
            const titleElem = $('h2');
            if (!titleElem.length) return null;
            // Clean up title - remove newlines and extra spaces
            const title = titleElem.text().trim().replace(/\s+/g, ' ');
            
            // Book URL and ID
            const bookLink = titleElem.find('a');
            const bookUrl = bookLink.attr('href') || '';
            const match = bookUrl.match(/\/subject\/(\d+)\//);
            const doubanId = match ? match[1] : '';
            
            // Cover image
            const imgElem = $('img');
            const coverUrl = imgElem.attr('src') || '';
            
            // Publication info
            const pubElem = $('.pub');
            let author = '', publisher = '', pubDate = '';
            if (pubElem.length) {
                const pubText = pubElem.text().trim();
                const parts = pubText.split('/').map(p => p.trim());
                if (parts.length >= 1) author = parts[0];
                if (parts.length >= 2) publisher = parts[1];
                if (parts.length >= 3) pubDate = parts[parts.length - 1];
            }
            
            // Your rating
            const ratingElem = $('[class*="allstar"]');
            let yourRating = '';
            if (ratingElem.length) {
                const classes = ratingElem.attr('class') || '';
                const match = classes.match(/allstar(\d+)/);
                if (match) yourRating = match[1];
            }
            
            // Date added
            const dateElem = $('.date');
            const dateAdded = dateElem.text().trim().replace(/\s+/g, ' ');
            
            // Community rating
            const ratingNums = $('.rating_nums');
            const communityRating = ratingNums.text().trim();
            
            return {
                title,
                author,
                publisher,
                pub_date: pubDate,
                your_rating: yourRating,
                community_rating: communityRating,
                date_added: dateAdded,
                cover_url: coverUrl,
                book_url: bookUrl,
                douban_id: doubanId
            };
        } catch (error) {
            console.error('Error extracting book info:', error.message);
            return null;
        }
    }

    async scrapeList(listType) {
        const books = [];
        let page = 0;
        
        while (true) {
            const url = `${this.baseURL}/people/${this.username}/${listType}?start=${page * 15}`;
            console.log(`Fetching page ${page + 1}: ${url}`);
            
            const html = await this.fetchPage(url);
            if (!html) break;
            
            const $ = cheerio.load(html);
            const bookItems = $('.subject-item');
            
            if (!bookItems.length) {
                console.log(`No more books found on page ${page + 1}`);
                break;
            }
            
            console.log(`Found ${bookItems.length} books on page ${page + 1}`);
            
            bookItems.each((_, elem) => {
                const bookInfo = this.extractBookInfo(elem);
                if (bookInfo) books.push(bookInfo);
            });
            
            // Check if there's a next page
            const paginator = $('.paginator');
            if (paginator.length) {
                const nextLink = paginator.find('.next');
                if (nextLink.length && nextLink.html().includes('disabled')) {
                    console.log('Reached last page');
                    break;
                }
            }
            
            page++;
            
            // Safety limit
            if (page > 50) {
                console.log('Reached safety limit of 50 pages');
                break;
            }
        }
        
        return books;
    }

    saveToCSV(books, filename) {
        if (!books.length) {
            console.log(`No books to save to ${filename}`);
            return;
        }
        
        const headers = [
            'title', 'author', 'publisher', 'pub_date',
            'your_rating', 'community_rating', 'date_added',
            'cover_url', 'book_url', 'douban_id'
        ];
        
        let csv = headers.join(',') + '\n';
        
        books.forEach(book => {
            const values = headers.map(header => {
                let value = book[header] || '';
                // Escape quotes and wrap in quotes if contains comma
                value = value.replace(/"/g, '""');
                if (value.includes(',') || value.includes('\n') || value.includes('"')) {
                    value = `"${value}"`;
                }
                return value;
            });
            csv += values.join(',') + '\n';
        });
        
        fs.writeFileSync(filename, '\ufeff' + csv, 'utf8');
        console.log(`Saved ${books.length} books to ${filename}`);
    }

    async run() {
        console.log(`Starting to scrape book lists for user: ${this.username}\n`);
        
        // Scrape wish list
        console.log('=== Scraping Wish List (Want to Read) ===');
        const wishBooks = await this.scrapeList('wish');
        this.saveToCSV(wishBooks, 'douban_wish.csv');
        console.log(`Expected: ~220 books, Got: ${wishBooks.length} books\n`);
        
        // Scrape doing list
        console.log('=== Scraping Doing List (Currently Reading) ===');
        const doingBooks = await this.scrapeList('do');
        this.saveToCSV(doingBooks, 'douban_doing.csv');
        console.log(`Expected: ~6 books, Got: ${doingBooks.length} books\n`);
        
        // Scrape collect list
        console.log('=== Scraping Collect List (Read) ===');
        const collectBooks = await this.scrapeList('collect');
        this.saveToCSV(collectBooks, 'douban_read.csv');
        console.log(`Expected: ~110 books, Got: ${collectBooks.length} books\n`);
        
        // Summary
        const total = wishBooks.length + doingBooks.length + collectBooks.length;
        console.log('=== Summary ===');
        console.log(`Wish list: ${wishBooks.length} books -> douban_wish.csv`);
        console.log(`Doing list: ${doingBooks.length} books -> douban_doing.csv`);
        console.log(`Read list: ${collectBooks.length} books -> douban_read.csv`);
        console.log(`Total: ${total} books extracted`);
    }
}

async function main() {
    const username = 'songyuncen';
    const scraper = new DoubanBookScraper(username);
    await scraper.run();
}

main().catch(console.error);
