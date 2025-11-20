#!/bin/bash

# Test script for FTP Video Crawler API

echo "Testing FTP Video Crawler API"
echo "=============================="
echo ""

# Test 1: Health check
echo "1. Testing health endpoint..."
curl -s http://localhost:3000/api/health | json_pp
echo ""
echo ""

# Test 2: Crawl endpoint (with example FTP URL)
echo "2. Testing crawl endpoint with example FTP server..."
echo "   Note: Replace with actual FTP URL for real testing"
curl -s -X POST http://localhost:3000/api/crawl \
  -H "Content-Type: application/json" \
  -d '{"ftpUrl": "ftp://ftp.gnu.org", "maxPages": 3}' | json_pp
echo ""
echo ""

# Test 3: History endpoint
echo "3. Testing history endpoint..."
curl -s http://localhost:3000/api/history | json_pp
echo ""

echo "=============================="
echo "Tests completed!"
