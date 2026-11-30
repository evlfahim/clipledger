#!/usr/bin/env node
import { createCore } from 'clipledger-core';

const core = createCore();
console.log(`clipledger v${core.version}`);
