# Douban Book Scraper

A Node.js tool to extract book lists from Douban (豆瓣读书) and save them to CSV files.

## Features

- Extract three book lists:
  - **Wish list** (想读) - Books you want to read
  - **Doing list** (在读) - Books you're currently reading
  - **Collect list** (读过) - Books you've read
- Handles pagination automatically
- Respects rate limits (adds delays between requests)
- Saves data to CSV format
- Extracts: title, author, publisher, ratings, dates, cover URLs, and more

## Installation

```bash
npm install
```

## Usage

1. Edit the script to use your Douban username:
```javascript
const username = 'your_username';  // Change this
```

2. Run the scraper:
```bash
node scrape_douban_books.js
```

3. Check the generated CSV files:
   - `douban_wish.csv` - Want to read
   - `douban_doing.csv` - Currently reading
   - `douban_read.csv` - Read

## Output Format

CSV columns:
- `title` - Book title
- `author` - Author name
- `publisher` - Publisher
- `pub_date` - Publication date
- `your_rating` - Your rating (if any)
- `community_rating` - Douban community rating
- `date_added` - Date added to list
- `cover_url` - Cover image URL
- `book_url` - Book detail page URL
- `douban_id` - Douban book ID

## Notes

- The scraper includes rate limiting (2-3 seconds between requests) to be respectful to Douban's servers
- If you get 403 errors, the script will retry with delays
- Some lists may require you to be logged in (currently uses public pages)

## Requirements

- Node.js 14+
- axios
- cheerio

## License

MIT
