/**
 * The tests import `bun:test`, so its declarations, and only those: the rest
 * of Bun's types would bring Node's in, which this library must not lean on.
 */
/// <reference types="bun-types/test" />
