#!/usr/bin/env python3
"""
Douban Book List Scraper
Extracts book lists from Douban and saves to CSV files.
"""

import requests
from bs4 import BeautifulSoup
import csv
import time
import re
from typing import List, Dict, Optional
from urllib.parse import urljoin


class DoubanBookScraper:
    BASE_URL = "https://book.douban.com"
    USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"

    def __init__(self, username: str):
        self.username = username
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": self.USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
                "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            }
        )

    def _fetch_page(self, url: str) -> Optional[str]:
        """Fetch a single page with error handling and rate limiting."""
        try:
            response = self.session.get(url, timeout=30)
            response.raise_for_status()
            time.sleep(1.5)  # Rate limiting - be respectful to server
            return response.text
        except requests.RequestException as e:
            print(f"Error fetching {url}: {e}")
            return None

    def _extract_book_info(self, book_item: BeautifulSoup) -> Optional[Dict]:
        """Extract book information from a single book item element."""
        try:
            # Title
            title_elem = book_item.find("h2")
            if not title_elem:
                return None
            title = title_elem.get_text(strip=True)

            # Book URL and ID
            book_link = title_elem.find("a")
            book_url = book_link["href"] if book_link else ""
            douban_id = ""
            if book_url:
                match = re.search(r"/subject/(\d+)/", book_url)
                if match:
                    douban_id = match.group(1)

            # Cover image
            img_elem = book_item.find("img")
            cover_url = img_elem["src"] if img_elem else ""

            # Publication info (contains author, publisher, date)
            pub_elem = book_item.find("div", class_="pub")
            author = ""
            publisher = ""
            pub_date = ""
            if pub_elem:
                pub_text = pub_elem.get_text(strip=True)
                parts = [p.strip() for p in pub_text.split("/")]
                if len(parts) >= 1:
                    author = parts[0]
                if len(parts) >= 2:
                    publisher = parts[1]
                if len(parts) >= 3:
                    pub_date = parts[-1]

            # Your rating (if available)
            rating_elem = book_item.find("span", class_=re.compile(r"allstar\d+"))
            your_rating = ""
            if rating_elem:
                rating_class = rating_elem.get("class", [])
                for cls in rating_class:
                    if cls.startswith("allstar"):
                        your_rating = cls.replace("allstar", "")
                        break

            # Date added to list
            date_elem = book_item.find("span", class_="date")
            date_added = date_elem.get_text(strip=True) if date_elem else ""

            # Book rating (from Douban community)
            rating_nums = book_item.find("span", class_="rating_nums")
            community_rating = rating_nums.get_text(strip=True) if rating_nums else ""

            return {
                "title": title,
                "author": author,
                "publisher": publisher,
                "pub_date": pub_date,
                "your_rating": your_rating,
                "community_rating": community_rating,
                "date_added": date_added,
                "cover_url": cover_url,
                "book_url": book_url,
                "douban_id": douban_id,
            }
        except Exception as e:
            print(f"Error extracting book info: {e}")
            return None

    def scrape_list(self, list_type: str) -> List[Dict]:
        """
        Scrape a complete book list (handles pagination).
        list_type: 'wish', 'do', or 'collect'
        """
        books = []
        page = 0

        while True:
            url = (
                f"{self.BASE_URL}/people/{self.username}/{list_type}?start={page * 15}"
            )
            print(f"Fetching page {page + 1}: {url}")

            html = self._fetch_page(url)
            if not html:
                break

            soup = BeautifulSoup(html, "html.parser")

            # Find all book items
            book_items = soup.find_all("li", class_="subject-item")

            if not book_items:
                print(f"No more books found on page {page + 1}")
                break

            print(f"Found {len(book_items)} books on page {page + 1}")

            for book_item in book_items:
                book_info = self._extract_book_info(book_item)
                if book_info:
                    books.append(book_info)

            # Check if there's a next page
            paginator = soup.find("div", class_="paginator")
            if paginator:
                next_link = paginator.find("span", class_="next")
                if next_link and "disabled" in str(next_link):
                    print("Reached last page")
                    break

            page += 1

            # Safety limit
            if page > 50:
                print("Reached safety limit of 50 pages")
                break

        return books

    def save_to_csv(self, books: List[Dict], filename: str):
        """Save book list to CSV file."""
        if not books:
            print(f"No books to save to {filename}")
            return

        fieldnames = [
            "title",
            "author",
            "publisher",
            "pub_date",
            "your_rating",
            "community_rating",
            "date_added",
            "cover_url",
            "book_url",
            "douban_id",
        ]

        with open(filename, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(books)

        print(f"Saved {len(books)} books to {filename}")

    def run(self):
        """Run the complete scraping process."""
        print(f"Starting to scrape book lists for user: {self.username}\n")

        # Scrape wish list (want to read)
        print("=== Scraping Wish List (Want to Read) ===")
        wish_books = self.scrape_list("wish")
        self.save_to_csv(wish_books, "douban_wish.csv")
        print(f"Expected: ~220 books, Got: {len(wish_books)} books\n")

        # Scrape doing list (currently reading)
        print("=== Scraping Doing List (Currently Reading) ===")
        doing_books = self.scrape_list("do")
        self.save_to_csv(doing_books, "douban_doing.csv")
        print(f"Expected: ~6 books, Got: {len(doing_books)} books\n")

        # Scrape collect list (read)
        print("=== Scraping Collect List (Read) ===")
        collect_books = self.scrape_list("collect")
        self.save_to_csv(collect_books, "douban_read.csv")
        print(f"Expected: ~110 books, Got: {len(collect_books)} books\n")

        # Summary
        total = len(wish_books) + len(doing_books) + len(collect_books)
        print(f"=== Summary ===")
        print(f"Wish list: {len(wish_books)} books -> douban_wish.csv")
        print(f"Doing list: {len(doing_books)} books -> douban_doing.csv")
        print(f"Read list: {len(collect_books)} books -> douban_read.csv")
        print(f"Total: {total} books extracted")


def main():
    # Your Douban username
    username = "songyuncen"

    scraper = DoubanBookScraper(username)
    scraper.run()


if __name__ == "__main__":
    main()
