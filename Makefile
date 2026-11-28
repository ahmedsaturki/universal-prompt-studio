.PHONY: all init build test clean

all: build

init:
	@npm install
	@cd packages/core && npm install
	@cd packages/pipeline && npm install
	@cd packages/evaluation && npm install
	@cd packages/mcp-server && npm install
	@cd packages/shared && npm install

build:
	@npm run build

test:
	@npm run test

clean:
	rm -rf packages/*/dist
	rm -rf node_modules