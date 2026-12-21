# Licensed under the MIT License
# https://github.com/craigahobbs/adventure/blob/main/LICENSE


# Download javascript-build
JAVASCRIPT_BUILD_DIR ?= ../javascript-build
define WGET
ifeq '$$(wildcard $(notdir $(1)))' ''
$$(info Downloading $(notdir $(1)))
$$(shell [ -f $(JAVASCRIPT_BUILD_DIR)/$(notdir $(1)) ] && cp $(JAVASCRIPT_BUILD_DIR)/$(notdir $(1)) . || $(call WGET_CMD, $(1)))
endif
endef
WGET_CMD = if command -v wget >/dev/null 2>&1; then wget -q -c $(1); else curl -f -Os $(1); fi
$(eval $(call WGET, https://craigahobbs.github.io/javascript-build/Makefile.base))
$(eval $(call WGET, https://craigahobbs.github.io/javascript-build/jsdoc.json))


# The published site (make gh-pages) - the game (make app)
GHPAGES_SRC := build/app/

# The icon's PNG files - the favicon's fallback and the home screen's icon
ICONS_RENDERS := favicon-32:32:32:transparent apple-touch-icon:180:180:icon


# Include javascript-build
USE_JSDOM := 1
include Makefile.base


# The maintainer's own packages are exempt from the minimum release age
RELEASE_AGE_EXCLUDE := picovox


# The generated voice commands module (lib/commands.js) isn't linted, covered, or documented
LINT_ARGS := $(LINT_ARGS) --ignore-pattern 'lib/commands.js'
C8_ARGS := $(C8_ARGS) --exclude='**/lib/commands.js'
JSDOC_ARGS := -c jsdoc.json -r README.md $(filter-out lib/commands.js,$(wildcard lib/*.js))


clean:
	rm -rf Makefile.base jsdoc.json lib/commands.js


help:
	@echo '            [app|commands|run|validate]'


# The tests and the documentation import the compiled voice commands
_test _cover _doc: lib/commands.js


# PicoHear and voice-commands come from the checkouts beside this one until they're published: copied, not linked
# (.npmrc's install-links - a static host may not follow links), and copied again when they change (npm keeps a copy of
# the same version)
build/npm.build: build/siblings.build

build/siblings.build: $(wildcard ../picohear/package.json ../picohear/lib/*.js ../picohear/lib/models/* \
		../voice-commands/package.json ../voice-commands/lib/*.js ../voice-commands/tools/compileCommands.js)
	rm -rf node_modules/picohear node_modules/voice-commands
	mkdir -p $(dir $@)
	touch $@


# Compile the voice commands (commands.json) to lib/commands.js - the commands' regular expressions, and the phrase model
# the speech recognizer favors
.PHONY: commands
commands: lib/commands.js

lib/commands.js: commands.json build/npm.build
	$(NODE_SHELL) npx voice-commands-compile commands.json $@


# The game's static site, build/app/ - as the repository has it: the page, its modules (lib/), its styles and icons
# (static/), and PicoHear, PicoVox, and voice-commands (node_modules/<package>/), where the page's import map has them
.PHONY: app
commit: app
app: lib/commands.js
	rm -rf build/app/
	mkdir -p build/app/node_modules/picohear build/app/node_modules/picovox build/app/node_modules/voice-commands
	cp -R index.html LICENSE lib static build/app/
	for package in picohear picovox voice-commands; do \
		cp -R node_modules/$$package/lib node_modules/$$package/package.json node_modules/$$package/LICENSE \
			build/app/node_modules/$$package/; \
	done


# Serve the game at http://localhost:8000/ - the microphone needs localhost or HTTPS
PORT ?= 8000

.PHONY: run
run: lib/commands.js
	@echo 'Open http://localhost:$(PORT)/'
	python3 -m http.server $(PORT) --bind 127.0.0.1


# Validate the voice commands with the development cases, spoken by 8 macOS voices (voice-commands' validator, from its
# checkout beside this one)
VOICE_COMMANDS_DIR ?= ../voice-commands

.PHONY: validate
validate:
	node $(VOICE_COMMANDS_DIR)/tools/validate.js test/voice-dev.json --commands=commands.json
