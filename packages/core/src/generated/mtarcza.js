/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars*/
import $protobuf from "protobufjs/minimal.js";
$protobuf.util.Long = undefined;
$protobuf.configure();

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;

// Exported root namespace
const $root = $protobuf.roots["default"] || ($protobuf.roots["default"] = {});

export const mtarcza = $root.mtarcza = (() => {

    /**
     * Namespace mtarcza.
     * @exports mtarcza
     * @namespace
     */
    const mtarcza = {};

    mtarcza.v1 = (function() {

        /**
         * Namespace v1.
         * @memberof mtarcza
         * @namespace
         */
        const v1 = {};

        /**
         * ProductCategory enum.
         * @name mtarcza.v1.ProductCategory
         * @enum {number}
         * @property {number} CATEGORY_UNSPECIFIED=0 CATEGORY_UNSPECIFIED value
         * @property {number} CATEGORY_WATER=1 CATEGORY_WATER value
         * @property {number} CATEGORY_FOOD=2 CATEGORY_FOOD value
         * @property {number} CATEGORY_MEDICINE=3 CATEGORY_MEDICINE value
         * @property {number} CATEGORY_PRESCRIPTION=4 CATEGORY_PRESCRIPTION value
         */
        v1.ProductCategory = (function() {
            const valuesById = {}, values = Object.create(valuesById);
            values[valuesById[0] = "CATEGORY_UNSPECIFIED"] = 0;
            values[valuesById[1] = "CATEGORY_WATER"] = 1;
            values[valuesById[2] = "CATEGORY_FOOD"] = 2;
            values[valuesById[3] = "CATEGORY_MEDICINE"] = 3;
            values[valuesById[4] = "CATEGORY_PRESCRIPTION"] = 4;
            return values;
        })();

        /**
         * PayloadType enum.
         * @name mtarcza.v1.PayloadType
         * @enum {number}
         * @property {number} PAYLOAD_UNSPECIFIED=0 PAYLOAD_UNSPECIFIED value
         * @property {number} PAYLOAD_WALLET_CERT=1 PAYLOAD_WALLET_CERT value
         * @property {number} PAYLOAD_RX_CERT=2 PAYLOAD_RX_CERT value
         * @property {number} PAYLOAD_GOSSIP_BATCH=3 PAYLOAD_GOSSIP_BATCH value
         * @property {number} PAYLOAD_PAYMENT_REQUEST=4 PAYLOAD_PAYMENT_REQUEST value
         * @property {number} PAYLOAD_PAYMENT_RECEIPT=5 PAYLOAD_PAYMENT_RECEIPT value
         * @property {number} PAYLOAD_SYNC_UPLOAD=6 PAYLOAD_SYNC_UPLOAD value
         */
        v1.PayloadType = (function() {
            const valuesById = {}, values = Object.create(valuesById);
            values[valuesById[0] = "PAYLOAD_UNSPECIFIED"] = 0;
            values[valuesById[1] = "PAYLOAD_WALLET_CERT"] = 1;
            values[valuesById[2] = "PAYLOAD_RX_CERT"] = 2;
            values[valuesById[3] = "PAYLOAD_GOSSIP_BATCH"] = 3;
            values[valuesById[4] = "PAYLOAD_PAYMENT_REQUEST"] = 4;
            values[valuesById[5] = "PAYLOAD_PAYMENT_RECEIPT"] = 5;
            values[valuesById[6] = "PAYLOAD_SYNC_UPLOAD"] = 6;
            return values;
        })();

        v1.SignedEnvelope = (function() {

            /**
             * Properties of a SignedEnvelope.
             * @memberof mtarcza.v1
             * @interface ISignedEnvelope
             * @property {mtarcza.v1.PayloadType|null} [payload_type] SignedEnvelope payload_type
             * @property {number|null} [signer_id] SignedEnvelope signer_id
             * @property {Uint8Array|null} [signer_pubkey] SignedEnvelope signer_pubkey
             * @property {Uint8Array|null} [payload] SignedEnvelope payload
             * @property {Uint8Array|null} [signature] SignedEnvelope signature
             */

            /**
             * Constructs a new SignedEnvelope.
             * @memberof mtarcza.v1
             * @classdesc Represents a SignedEnvelope.
             * @implements ISignedEnvelope
             * @constructor
             * @param {mtarcza.v1.ISignedEnvelope=} [properties] Properties to set
             */
            function SignedEnvelope(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * SignedEnvelope payload_type.
             * @member {mtarcza.v1.PayloadType} payload_type
             * @memberof mtarcza.v1.SignedEnvelope
             * @instance
             */
            SignedEnvelope.prototype.payload_type = 0;

            /**
             * SignedEnvelope signer_id.
             * @member {number} signer_id
             * @memberof mtarcza.v1.SignedEnvelope
             * @instance
             */
            SignedEnvelope.prototype.signer_id = 0;

            /**
             * SignedEnvelope signer_pubkey.
             * @member {Uint8Array} signer_pubkey
             * @memberof mtarcza.v1.SignedEnvelope
             * @instance
             */
            SignedEnvelope.prototype.signer_pubkey = $util.newBuffer([]);

            /**
             * SignedEnvelope payload.
             * @member {Uint8Array} payload
             * @memberof mtarcza.v1.SignedEnvelope
             * @instance
             */
            SignedEnvelope.prototype.payload = $util.newBuffer([]);

            /**
             * SignedEnvelope signature.
             * @member {Uint8Array} signature
             * @memberof mtarcza.v1.SignedEnvelope
             * @instance
             */
            SignedEnvelope.prototype.signature = $util.newBuffer([]);

            /**
             * Creates a new SignedEnvelope instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.SignedEnvelope
             * @static
             * @param {mtarcza.v1.ISignedEnvelope=} [properties] Properties to set
             * @returns {mtarcza.v1.SignedEnvelope} SignedEnvelope instance
             */
            SignedEnvelope.create = function create(properties) {
                return new SignedEnvelope(properties);
            };

            /**
             * Encodes the specified SignedEnvelope message. Does not implicitly {@link mtarcza.v1.SignedEnvelope.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.SignedEnvelope
             * @static
             * @param {mtarcza.v1.ISignedEnvelope} message SignedEnvelope message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            SignedEnvelope.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.payload_type != null && Object.hasOwnProperty.call(message, "payload_type"))
                    writer.uint32(/* id 1, wireType 0 =*/8).int32(message.payload_type);
                if (message.signer_id != null && Object.hasOwnProperty.call(message, "signer_id"))
                    writer.uint32(/* id 2, wireType 0 =*/16).uint32(message.signer_id);
                if (message.signer_pubkey != null && Object.hasOwnProperty.call(message, "signer_pubkey"))
                    writer.uint32(/* id 3, wireType 2 =*/26).bytes(message.signer_pubkey);
                if (message.payload != null && Object.hasOwnProperty.call(message, "payload"))
                    writer.uint32(/* id 4, wireType 2 =*/34).bytes(message.payload);
                if (message.signature != null && Object.hasOwnProperty.call(message, "signature"))
                    writer.uint32(/* id 5, wireType 2 =*/42).bytes(message.signature);
                return writer;
            };

            /**
             * Decodes a SignedEnvelope message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.SignedEnvelope
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.SignedEnvelope} SignedEnvelope
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            SignedEnvelope.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.SignedEnvelope();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.payload_type = reader.int32();
                            break;
                        }
                    case 2: {
                            message.signer_id = reader.uint32();
                            break;
                        }
                    case 3: {
                            message.signer_pubkey = reader.bytes();
                            break;
                        }
                    case 4: {
                            message.payload = reader.bytes();
                            break;
                        }
                    case 5: {
                            message.signature = reader.bytes();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a SignedEnvelope message.
             * @function verify
             * @memberof mtarcza.v1.SignedEnvelope
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            SignedEnvelope.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.payload_type != null && Object.hasOwnProperty.call(message, "payload_type"))
                    switch (message.payload_type) {
                    default:
                        return "payload_type: enum value expected";
                    case 0:
                    case 1:
                    case 2:
                    case 3:
                    case 4:
                    case 5:
                    case 6:
                        break;
                    }
                if (message.signer_id != null && Object.hasOwnProperty.call(message, "signer_id"))
                    if (!$util.isInteger(message.signer_id))
                        return "signer_id: integer expected";
                if (message.signer_pubkey != null && Object.hasOwnProperty.call(message, "signer_pubkey"))
                    if (!(message.signer_pubkey && typeof message.signer_pubkey.length === "number" || $util.isString(message.signer_pubkey)))
                        return "signer_pubkey: buffer expected";
                if (message.payload != null && Object.hasOwnProperty.call(message, "payload"))
                    if (!(message.payload && typeof message.payload.length === "number" || $util.isString(message.payload)))
                        return "payload: buffer expected";
                if (message.signature != null && Object.hasOwnProperty.call(message, "signature"))
                    if (!(message.signature && typeof message.signature.length === "number" || $util.isString(message.signature)))
                        return "signature: buffer expected";
                return null;
            };

            /**
             * Creates a SignedEnvelope message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.SignedEnvelope
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.SignedEnvelope} SignedEnvelope
             */
            SignedEnvelope.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.SignedEnvelope)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.SignedEnvelope: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.SignedEnvelope();
                switch (object.payload_type) {
                default:
                    if (typeof object.payload_type === "number") {
                        message.payload_type = object.payload_type;
                        break;
                    }
                    break;
                case "PAYLOAD_UNSPECIFIED":
                case 0:
                    message.payload_type = 0;
                    break;
                case "PAYLOAD_WALLET_CERT":
                case 1:
                    message.payload_type = 1;
                    break;
                case "PAYLOAD_RX_CERT":
                case 2:
                    message.payload_type = 2;
                    break;
                case "PAYLOAD_GOSSIP_BATCH":
                case 3:
                    message.payload_type = 3;
                    break;
                case "PAYLOAD_PAYMENT_REQUEST":
                case 4:
                    message.payload_type = 4;
                    break;
                case "PAYLOAD_PAYMENT_RECEIPT":
                case 5:
                    message.payload_type = 5;
                    break;
                case "PAYLOAD_SYNC_UPLOAD":
                case 6:
                    message.payload_type = 6;
                    break;
                }
                if (object.signer_id != null)
                    message.signer_id = object.signer_id >>> 0;
                if (object.signer_pubkey != null)
                    if (typeof object.signer_pubkey === "string")
                        $util.base64.decode(object.signer_pubkey, message.signer_pubkey = $util.newBuffer($util.base64.length(object.signer_pubkey)), 0);
                    else if (object.signer_pubkey.length >= 0)
                        message.signer_pubkey = object.signer_pubkey;
                if (object.payload != null)
                    if (typeof object.payload === "string")
                        $util.base64.decode(object.payload, message.payload = $util.newBuffer($util.base64.length(object.payload)), 0);
                    else if (object.payload.length >= 0)
                        message.payload = object.payload;
                if (object.signature != null)
                    if (typeof object.signature === "string")
                        $util.base64.decode(object.signature, message.signature = $util.newBuffer($util.base64.length(object.signature)), 0);
                    else if (object.signature.length >= 0)
                        message.signature = object.signature;
                return message;
            };

            /**
             * Creates a plain object from a SignedEnvelope message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.SignedEnvelope
             * @static
             * @param {mtarcza.v1.SignedEnvelope} message SignedEnvelope
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            SignedEnvelope.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    object.payload_type = options.enums === String ? "PAYLOAD_UNSPECIFIED" : 0;
                    object.signer_id = 0;
                    if (options.bytes === String)
                        object.signer_pubkey = "";
                    else {
                        object.signer_pubkey = [];
                        if (options.bytes !== Array)
                            object.signer_pubkey = $util.newBuffer(object.signer_pubkey);
                    }
                    if (options.bytes === String)
                        object.payload = "";
                    else {
                        object.payload = [];
                        if (options.bytes !== Array)
                            object.payload = $util.newBuffer(object.payload);
                    }
                    if (options.bytes === String)
                        object.signature = "";
                    else {
                        object.signature = [];
                        if (options.bytes !== Array)
                            object.signature = $util.newBuffer(object.signature);
                    }
                }
                if (message.payload_type != null && Object.hasOwnProperty.call(message, "payload_type"))
                    object.payload_type = options.enums === String ? $root.mtarcza.v1.PayloadType[message.payload_type] === undefined ? message.payload_type : $root.mtarcza.v1.PayloadType[message.payload_type] : message.payload_type;
                if (message.signer_id != null && Object.hasOwnProperty.call(message, "signer_id"))
                    object.signer_id = message.signer_id;
                if (message.signer_pubkey != null && Object.hasOwnProperty.call(message, "signer_pubkey"))
                    object.signer_pubkey = options.bytes === String ? $util.base64.encode(message.signer_pubkey, 0, message.signer_pubkey.length) : options.bytes === Array ? Array.prototype.slice.call(message.signer_pubkey) : message.signer_pubkey;
                if (message.payload != null && Object.hasOwnProperty.call(message, "payload"))
                    object.payload = options.bytes === String ? $util.base64.encode(message.payload, 0, message.payload.length) : options.bytes === Array ? Array.prototype.slice.call(message.payload) : message.payload;
                if (message.signature != null && Object.hasOwnProperty.call(message, "signature"))
                    object.signature = options.bytes === String ? $util.base64.encode(message.signature, 0, message.signature.length) : options.bytes === Array ? Array.prototype.slice.call(message.signature) : message.signature;
                return object;
            };

            /**
             * Converts this SignedEnvelope to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.SignedEnvelope
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            SignedEnvelope.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for SignedEnvelope
             * @function getTypeUrl
             * @memberof mtarcza.v1.SignedEnvelope
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            SignedEnvelope.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.SignedEnvelope";
            };

            return SignedEnvelope;
        })();

        v1.WalletCertificate = (function() {

            /**
             * Properties of a WalletCertificate.
             * @memberof mtarcza.v1
             * @interface IWalletCertificate
             * @property {Uint8Array|null} [wallet_id] WalletCertificate wallet_id
             * @property {Uint8Array|null} [client_pubkey] WalletCertificate client_pubkey
             * @property {number|null} [max_total_grosze] WalletCertificate max_total_grosze
             * @property {number|null} [max_tx_grosze] WalletCertificate max_tx_grosze
             * @property {number|null} [valid_until_sec] WalletCertificate valid_until_sec
             * @property {number|null} [tier] WalletCertificate tier
             */

            /**
             * Constructs a new WalletCertificate.
             * @memberof mtarcza.v1
             * @classdesc Represents a WalletCertificate.
             * @implements IWalletCertificate
             * @constructor
             * @param {mtarcza.v1.IWalletCertificate=} [properties] Properties to set
             */
            function WalletCertificate(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * WalletCertificate wallet_id.
             * @member {Uint8Array} wallet_id
             * @memberof mtarcza.v1.WalletCertificate
             * @instance
             */
            WalletCertificate.prototype.wallet_id = $util.newBuffer([]);

            /**
             * WalletCertificate client_pubkey.
             * @member {Uint8Array} client_pubkey
             * @memberof mtarcza.v1.WalletCertificate
             * @instance
             */
            WalletCertificate.prototype.client_pubkey = $util.newBuffer([]);

            /**
             * WalletCertificate max_total_grosze.
             * @member {number} max_total_grosze
             * @memberof mtarcza.v1.WalletCertificate
             * @instance
             */
            WalletCertificate.prototype.max_total_grosze = 0;

            /**
             * WalletCertificate max_tx_grosze.
             * @member {number} max_tx_grosze
             * @memberof mtarcza.v1.WalletCertificate
             * @instance
             */
            WalletCertificate.prototype.max_tx_grosze = 0;

            /**
             * WalletCertificate valid_until_sec.
             * @member {number} valid_until_sec
             * @memberof mtarcza.v1.WalletCertificate
             * @instance
             */
            WalletCertificate.prototype.valid_until_sec = $util.Long ? $util.Long.fromBits(0,0,true) : 0;

            /**
             * WalletCertificate tier.
             * @member {number} tier
             * @memberof mtarcza.v1.WalletCertificate
             * @instance
             */
            WalletCertificate.prototype.tier = 0;

            /**
             * Creates a new WalletCertificate instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.WalletCertificate
             * @static
             * @param {mtarcza.v1.IWalletCertificate=} [properties] Properties to set
             * @returns {mtarcza.v1.WalletCertificate} WalletCertificate instance
             */
            WalletCertificate.create = function create(properties) {
                return new WalletCertificate(properties);
            };

            /**
             * Encodes the specified WalletCertificate message. Does not implicitly {@link mtarcza.v1.WalletCertificate.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.WalletCertificate
             * @static
             * @param {mtarcza.v1.IWalletCertificate} message WalletCertificate message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            WalletCertificate.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.wallet_id != null && Object.hasOwnProperty.call(message, "wallet_id"))
                    writer.uint32(/* id 1, wireType 2 =*/10).bytes(message.wallet_id);
                if (message.client_pubkey != null && Object.hasOwnProperty.call(message, "client_pubkey"))
                    writer.uint32(/* id 2, wireType 2 =*/18).bytes(message.client_pubkey);
                if (message.max_total_grosze != null && Object.hasOwnProperty.call(message, "max_total_grosze"))
                    writer.uint32(/* id 3, wireType 0 =*/24).uint32(message.max_total_grosze);
                if (message.max_tx_grosze != null && Object.hasOwnProperty.call(message, "max_tx_grosze"))
                    writer.uint32(/* id 4, wireType 0 =*/32).uint32(message.max_tx_grosze);
                if (message.valid_until_sec != null && Object.hasOwnProperty.call(message, "valid_until_sec"))
                    writer.uint32(/* id 5, wireType 0 =*/40).uint64(message.valid_until_sec);
                if (message.tier != null && Object.hasOwnProperty.call(message, "tier"))
                    writer.uint32(/* id 6, wireType 0 =*/48).uint32(message.tier);
                return writer;
            };

            /**
             * Decodes a WalletCertificate message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.WalletCertificate
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.WalletCertificate} WalletCertificate
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            WalletCertificate.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.WalletCertificate();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.wallet_id = reader.bytes();
                            break;
                        }
                    case 2: {
                            message.client_pubkey = reader.bytes();
                            break;
                        }
                    case 3: {
                            message.max_total_grosze = reader.uint32();
                            break;
                        }
                    case 4: {
                            message.max_tx_grosze = reader.uint32();
                            break;
                        }
                    case 5: {
                            message.valid_until_sec = reader.uint64();
                            break;
                        }
                    case 6: {
                            message.tier = reader.uint32();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a WalletCertificate message.
             * @function verify
             * @memberof mtarcza.v1.WalletCertificate
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            WalletCertificate.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.wallet_id != null && Object.hasOwnProperty.call(message, "wallet_id"))
                    if (!(message.wallet_id && typeof message.wallet_id.length === "number" || $util.isString(message.wallet_id)))
                        return "wallet_id: buffer expected";
                if (message.client_pubkey != null && Object.hasOwnProperty.call(message, "client_pubkey"))
                    if (!(message.client_pubkey && typeof message.client_pubkey.length === "number" || $util.isString(message.client_pubkey)))
                        return "client_pubkey: buffer expected";
                if (message.max_total_grosze != null && Object.hasOwnProperty.call(message, "max_total_grosze"))
                    if (!$util.isInteger(message.max_total_grosze))
                        return "max_total_grosze: integer expected";
                if (message.max_tx_grosze != null && Object.hasOwnProperty.call(message, "max_tx_grosze"))
                    if (!$util.isInteger(message.max_tx_grosze))
                        return "max_tx_grosze: integer expected";
                if (message.valid_until_sec != null && Object.hasOwnProperty.call(message, "valid_until_sec"))
                    if (!$util.isInteger(message.valid_until_sec) && !(message.valid_until_sec && $util.isInteger(message.valid_until_sec.low) && $util.isInteger(message.valid_until_sec.high)))
                        return "valid_until_sec: integer|Long expected";
                if (message.tier != null && Object.hasOwnProperty.call(message, "tier"))
                    if (!$util.isInteger(message.tier))
                        return "tier: integer expected";
                return null;
            };

            /**
             * Creates a WalletCertificate message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.WalletCertificate
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.WalletCertificate} WalletCertificate
             */
            WalletCertificate.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.WalletCertificate)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.WalletCertificate: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.WalletCertificate();
                if (object.wallet_id != null)
                    if (typeof object.wallet_id === "string")
                        $util.base64.decode(object.wallet_id, message.wallet_id = $util.newBuffer($util.base64.length(object.wallet_id)), 0);
                    else if (object.wallet_id.length >= 0)
                        message.wallet_id = object.wallet_id;
                if (object.client_pubkey != null)
                    if (typeof object.client_pubkey === "string")
                        $util.base64.decode(object.client_pubkey, message.client_pubkey = $util.newBuffer($util.base64.length(object.client_pubkey)), 0);
                    else if (object.client_pubkey.length >= 0)
                        message.client_pubkey = object.client_pubkey;
                if (object.max_total_grosze != null)
                    message.max_total_grosze = object.max_total_grosze >>> 0;
                if (object.max_tx_grosze != null)
                    message.max_tx_grosze = object.max_tx_grosze >>> 0;
                if (object.valid_until_sec != null)
                    if ($util.Long)
                        message.valid_until_sec = $util.Long.fromValue(object.valid_until_sec, true);
                    else if (typeof object.valid_until_sec === "string")
                        message.valid_until_sec = parseInt(object.valid_until_sec, 10);
                    else if (typeof object.valid_until_sec === "number")
                        message.valid_until_sec = object.valid_until_sec;
                    else if (typeof object.valid_until_sec === "object")
                        message.valid_until_sec = new $util.LongBits(object.valid_until_sec.low >>> 0, object.valid_until_sec.high >>> 0).toNumber(true);
                if (object.tier != null)
                    message.tier = object.tier >>> 0;
                return message;
            };

            /**
             * Creates a plain object from a WalletCertificate message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.WalletCertificate
             * @static
             * @param {mtarcza.v1.WalletCertificate} message WalletCertificate
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            WalletCertificate.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    if (options.bytes === String)
                        object.wallet_id = "";
                    else {
                        object.wallet_id = [];
                        if (options.bytes !== Array)
                            object.wallet_id = $util.newBuffer(object.wallet_id);
                    }
                    if (options.bytes === String)
                        object.client_pubkey = "";
                    else {
                        object.client_pubkey = [];
                        if (options.bytes !== Array)
                            object.client_pubkey = $util.newBuffer(object.client_pubkey);
                    }
                    object.max_total_grosze = 0;
                    object.max_tx_grosze = 0;
                    if ($util.Long) {
                        let long = new $util.Long(0, 0, true);
                        object.valid_until_sec = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                    } else
                        object.valid_until_sec = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    object.tier = 0;
                }
                if (message.wallet_id != null && Object.hasOwnProperty.call(message, "wallet_id"))
                    object.wallet_id = options.bytes === String ? $util.base64.encode(message.wallet_id, 0, message.wallet_id.length) : options.bytes === Array ? Array.prototype.slice.call(message.wallet_id) : message.wallet_id;
                if (message.client_pubkey != null && Object.hasOwnProperty.call(message, "client_pubkey"))
                    object.client_pubkey = options.bytes === String ? $util.base64.encode(message.client_pubkey, 0, message.client_pubkey.length) : options.bytes === Array ? Array.prototype.slice.call(message.client_pubkey) : message.client_pubkey;
                if (message.max_total_grosze != null && Object.hasOwnProperty.call(message, "max_total_grosze"))
                    object.max_total_grosze = message.max_total_grosze;
                if (message.max_tx_grosze != null && Object.hasOwnProperty.call(message, "max_tx_grosze"))
                    object.max_tx_grosze = message.max_tx_grosze;
                if (message.valid_until_sec != null && Object.hasOwnProperty.call(message, "valid_until_sec"))
                    if (typeof BigInt !== "undefined" && options.longs === BigInt)
                        object.valid_until_sec = typeof message.valid_until_sec === "number" ? BigInt(message.valid_until_sec) : $util.Long.fromBits(message.valid_until_sec.low >>> 0, message.valid_until_sec.high >>> 0, true).toBigInt();
                    else if (typeof message.valid_until_sec === "number")
                        object.valid_until_sec = options.longs === String ? String(message.valid_until_sec) : message.valid_until_sec;
                    else
                        object.valid_until_sec = options.longs === String ? $util.Long.prototype.toString.call(message.valid_until_sec) : options.longs === Number ? new $util.LongBits(message.valid_until_sec.low >>> 0, message.valid_until_sec.high >>> 0).toNumber(true) : message.valid_until_sec;
                if (message.tier != null && Object.hasOwnProperty.call(message, "tier"))
                    object.tier = message.tier;
                return object;
            };

            /**
             * Converts this WalletCertificate to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.WalletCertificate
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            WalletCertificate.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for WalletCertificate
             * @function getTypeUrl
             * @memberof mtarcza.v1.WalletCertificate
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            WalletCertificate.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.WalletCertificate";
            };

            return WalletCertificate;
        })();

        v1.PrescriptionCertificate = (function() {

            /**
             * Properties of a PrescriptionCertificate.
             * @memberof mtarcza.v1
             * @interface IPrescriptionCertificate
             * @property {string|null} [prescription_id] PrescriptionCertificate prescription_id
             * @property {Uint8Array|null} [salt] PrescriptionCertificate salt
             * @property {string|null} [drug_label] PrescriptionCertificate drug_label
             * @property {number|null} [valid_until_sec] PrescriptionCertificate valid_until_sec
             */

            /**
             * Constructs a new PrescriptionCertificate.
             * @memberof mtarcza.v1
             * @classdesc Represents a PrescriptionCertificate.
             * @implements IPrescriptionCertificate
             * @constructor
             * @param {mtarcza.v1.IPrescriptionCertificate=} [properties] Properties to set
             */
            function PrescriptionCertificate(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * PrescriptionCertificate prescription_id.
             * @member {string} prescription_id
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @instance
             */
            PrescriptionCertificate.prototype.prescription_id = "";

            /**
             * PrescriptionCertificate salt.
             * @member {Uint8Array} salt
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @instance
             */
            PrescriptionCertificate.prototype.salt = $util.newBuffer([]);

            /**
             * PrescriptionCertificate drug_label.
             * @member {string} drug_label
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @instance
             */
            PrescriptionCertificate.prototype.drug_label = "";

            /**
             * PrescriptionCertificate valid_until_sec.
             * @member {number} valid_until_sec
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @instance
             */
            PrescriptionCertificate.prototype.valid_until_sec = $util.Long ? $util.Long.fromBits(0,0,true) : 0;

            /**
             * Creates a new PrescriptionCertificate instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @static
             * @param {mtarcza.v1.IPrescriptionCertificate=} [properties] Properties to set
             * @returns {mtarcza.v1.PrescriptionCertificate} PrescriptionCertificate instance
             */
            PrescriptionCertificate.create = function create(properties) {
                return new PrescriptionCertificate(properties);
            };

            /**
             * Encodes the specified PrescriptionCertificate message. Does not implicitly {@link mtarcza.v1.PrescriptionCertificate.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @static
             * @param {mtarcza.v1.IPrescriptionCertificate} message PrescriptionCertificate message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            PrescriptionCertificate.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.prescription_id != null && Object.hasOwnProperty.call(message, "prescription_id"))
                    writer.uint32(/* id 1, wireType 2 =*/10).string(message.prescription_id);
                if (message.salt != null && Object.hasOwnProperty.call(message, "salt"))
                    writer.uint32(/* id 2, wireType 2 =*/18).bytes(message.salt);
                if (message.drug_label != null && Object.hasOwnProperty.call(message, "drug_label"))
                    writer.uint32(/* id 3, wireType 2 =*/26).string(message.drug_label);
                if (message.valid_until_sec != null && Object.hasOwnProperty.call(message, "valid_until_sec"))
                    writer.uint32(/* id 4, wireType 0 =*/32).uint64(message.valid_until_sec);
                return writer;
            };

            /**
             * Decodes a PrescriptionCertificate message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.PrescriptionCertificate} PrescriptionCertificate
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            PrescriptionCertificate.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.PrescriptionCertificate();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.prescription_id = reader.string();
                            break;
                        }
                    case 2: {
                            message.salt = reader.bytes();
                            break;
                        }
                    case 3: {
                            message.drug_label = reader.string();
                            break;
                        }
                    case 4: {
                            message.valid_until_sec = reader.uint64();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a PrescriptionCertificate message.
             * @function verify
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            PrescriptionCertificate.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.prescription_id != null && Object.hasOwnProperty.call(message, "prescription_id"))
                    if (!$util.isString(message.prescription_id))
                        return "prescription_id: string expected";
                if (message.salt != null && Object.hasOwnProperty.call(message, "salt"))
                    if (!(message.salt && typeof message.salt.length === "number" || $util.isString(message.salt)))
                        return "salt: buffer expected";
                if (message.drug_label != null && Object.hasOwnProperty.call(message, "drug_label"))
                    if (!$util.isString(message.drug_label))
                        return "drug_label: string expected";
                if (message.valid_until_sec != null && Object.hasOwnProperty.call(message, "valid_until_sec"))
                    if (!$util.isInteger(message.valid_until_sec) && !(message.valid_until_sec && $util.isInteger(message.valid_until_sec.low) && $util.isInteger(message.valid_until_sec.high)))
                        return "valid_until_sec: integer|Long expected";
                return null;
            };

            /**
             * Creates a PrescriptionCertificate message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.PrescriptionCertificate} PrescriptionCertificate
             */
            PrescriptionCertificate.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.PrescriptionCertificate)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.PrescriptionCertificate: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.PrescriptionCertificate();
                if (object.prescription_id != null)
                    message.prescription_id = String(object.prescription_id);
                if (object.salt != null)
                    if (typeof object.salt === "string")
                        $util.base64.decode(object.salt, message.salt = $util.newBuffer($util.base64.length(object.salt)), 0);
                    else if (object.salt.length >= 0)
                        message.salt = object.salt;
                if (object.drug_label != null)
                    message.drug_label = String(object.drug_label);
                if (object.valid_until_sec != null)
                    if ($util.Long)
                        message.valid_until_sec = $util.Long.fromValue(object.valid_until_sec, true);
                    else if (typeof object.valid_until_sec === "string")
                        message.valid_until_sec = parseInt(object.valid_until_sec, 10);
                    else if (typeof object.valid_until_sec === "number")
                        message.valid_until_sec = object.valid_until_sec;
                    else if (typeof object.valid_until_sec === "object")
                        message.valid_until_sec = new $util.LongBits(object.valid_until_sec.low >>> 0, object.valid_until_sec.high >>> 0).toNumber(true);
                return message;
            };

            /**
             * Creates a plain object from a PrescriptionCertificate message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @static
             * @param {mtarcza.v1.PrescriptionCertificate} message PrescriptionCertificate
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            PrescriptionCertificate.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    object.prescription_id = "";
                    if (options.bytes === String)
                        object.salt = "";
                    else {
                        object.salt = [];
                        if (options.bytes !== Array)
                            object.salt = $util.newBuffer(object.salt);
                    }
                    object.drug_label = "";
                    if ($util.Long) {
                        let long = new $util.Long(0, 0, true);
                        object.valid_until_sec = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                    } else
                        object.valid_until_sec = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                }
                if (message.prescription_id != null && Object.hasOwnProperty.call(message, "prescription_id"))
                    object.prescription_id = message.prescription_id;
                if (message.salt != null && Object.hasOwnProperty.call(message, "salt"))
                    object.salt = options.bytes === String ? $util.base64.encode(message.salt, 0, message.salt.length) : options.bytes === Array ? Array.prototype.slice.call(message.salt) : message.salt;
                if (message.drug_label != null && Object.hasOwnProperty.call(message, "drug_label"))
                    object.drug_label = message.drug_label;
                if (message.valid_until_sec != null && Object.hasOwnProperty.call(message, "valid_until_sec"))
                    if (typeof BigInt !== "undefined" && options.longs === BigInt)
                        object.valid_until_sec = typeof message.valid_until_sec === "number" ? BigInt(message.valid_until_sec) : $util.Long.fromBits(message.valid_until_sec.low >>> 0, message.valid_until_sec.high >>> 0, true).toBigInt();
                    else if (typeof message.valid_until_sec === "number")
                        object.valid_until_sec = options.longs === String ? String(message.valid_until_sec) : message.valid_until_sec;
                    else
                        object.valid_until_sec = options.longs === String ? $util.Long.prototype.toString.call(message.valid_until_sec) : options.longs === Number ? new $util.LongBits(message.valid_until_sec.low >>> 0, message.valid_until_sec.high >>> 0).toNumber(true) : message.valid_until_sec;
                return object;
            };

            /**
             * Converts this PrescriptionCertificate to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            PrescriptionCertificate.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for PrescriptionCertificate
             * @function getTypeUrl
             * @memberof mtarcza.v1.PrescriptionCertificate
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            PrescriptionCertificate.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.PrescriptionCertificate";
            };

            return PrescriptionCertificate;
        })();

        v1.WalletStateRecord = (function() {

            /**
             * Properties of a WalletStateRecord.
             * @memberof mtarcza.v1
             * @interface IWalletStateRecord
             * @property {Uint8Array|null} [wallet_id_short] WalletStateRecord wallet_id_short
             * @property {number|null} [max_tx_seq] WalletStateRecord max_tx_seq
             * @property {number|null} [total_spent] WalletStateRecord total_spent
             * @property {number|null} [flags] WalletStateRecord flags
             * @property {number|null} [hop_count] WalletStateRecord hop_count
             * @property {Uint8Array|null} [last_tx_hash] WalletStateRecord last_tx_hash
             */

            /**
             * Constructs a new WalletStateRecord.
             * @memberof mtarcza.v1
             * @classdesc Represents a WalletStateRecord.
             * @implements IWalletStateRecord
             * @constructor
             * @param {mtarcza.v1.IWalletStateRecord=} [properties] Properties to set
             */
            function WalletStateRecord(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * WalletStateRecord wallet_id_short.
             * @member {Uint8Array} wallet_id_short
             * @memberof mtarcza.v1.WalletStateRecord
             * @instance
             */
            WalletStateRecord.prototype.wallet_id_short = $util.newBuffer([]);

            /**
             * WalletStateRecord max_tx_seq.
             * @member {number} max_tx_seq
             * @memberof mtarcza.v1.WalletStateRecord
             * @instance
             */
            WalletStateRecord.prototype.max_tx_seq = 0;

            /**
             * WalletStateRecord total_spent.
             * @member {number} total_spent
             * @memberof mtarcza.v1.WalletStateRecord
             * @instance
             */
            WalletStateRecord.prototype.total_spent = 0;

            /**
             * WalletStateRecord flags.
             * @member {number} flags
             * @memberof mtarcza.v1.WalletStateRecord
             * @instance
             */
            WalletStateRecord.prototype.flags = 0;

            /**
             * WalletStateRecord hop_count.
             * @member {number} hop_count
             * @memberof mtarcza.v1.WalletStateRecord
             * @instance
             */
            WalletStateRecord.prototype.hop_count = 0;

            /**
             * WalletStateRecord last_tx_hash.
             * @member {Uint8Array} last_tx_hash
             * @memberof mtarcza.v1.WalletStateRecord
             * @instance
             */
            WalletStateRecord.prototype.last_tx_hash = $util.newBuffer([]);

            /**
             * Creates a new WalletStateRecord instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.WalletStateRecord
             * @static
             * @param {mtarcza.v1.IWalletStateRecord=} [properties] Properties to set
             * @returns {mtarcza.v1.WalletStateRecord} WalletStateRecord instance
             */
            WalletStateRecord.create = function create(properties) {
                return new WalletStateRecord(properties);
            };

            /**
             * Encodes the specified WalletStateRecord message. Does not implicitly {@link mtarcza.v1.WalletStateRecord.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.WalletStateRecord
             * @static
             * @param {mtarcza.v1.IWalletStateRecord} message WalletStateRecord message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            WalletStateRecord.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.wallet_id_short != null && Object.hasOwnProperty.call(message, "wallet_id_short"))
                    writer.uint32(/* id 1, wireType 2 =*/10).bytes(message.wallet_id_short);
                if (message.max_tx_seq != null && Object.hasOwnProperty.call(message, "max_tx_seq"))
                    writer.uint32(/* id 2, wireType 0 =*/16).uint32(message.max_tx_seq);
                if (message.total_spent != null && Object.hasOwnProperty.call(message, "total_spent"))
                    writer.uint32(/* id 3, wireType 0 =*/24).uint32(message.total_spent);
                if (message.flags != null && Object.hasOwnProperty.call(message, "flags"))
                    writer.uint32(/* id 4, wireType 0 =*/32).uint32(message.flags);
                if (message.hop_count != null && Object.hasOwnProperty.call(message, "hop_count"))
                    writer.uint32(/* id 5, wireType 0 =*/40).uint32(message.hop_count);
                if (message.last_tx_hash != null && Object.hasOwnProperty.call(message, "last_tx_hash"))
                    writer.uint32(/* id 6, wireType 2 =*/50).bytes(message.last_tx_hash);
                return writer;
            };

            /**
             * Decodes a WalletStateRecord message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.WalletStateRecord
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.WalletStateRecord} WalletStateRecord
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            WalletStateRecord.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.WalletStateRecord();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.wallet_id_short = reader.bytes();
                            break;
                        }
                    case 2: {
                            message.max_tx_seq = reader.uint32();
                            break;
                        }
                    case 3: {
                            message.total_spent = reader.uint32();
                            break;
                        }
                    case 4: {
                            message.flags = reader.uint32();
                            break;
                        }
                    case 5: {
                            message.hop_count = reader.uint32();
                            break;
                        }
                    case 6: {
                            message.last_tx_hash = reader.bytes();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a WalletStateRecord message.
             * @function verify
             * @memberof mtarcza.v1.WalletStateRecord
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            WalletStateRecord.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.wallet_id_short != null && Object.hasOwnProperty.call(message, "wallet_id_short"))
                    if (!(message.wallet_id_short && typeof message.wallet_id_short.length === "number" || $util.isString(message.wallet_id_short)))
                        return "wallet_id_short: buffer expected";
                if (message.max_tx_seq != null && Object.hasOwnProperty.call(message, "max_tx_seq"))
                    if (!$util.isInteger(message.max_tx_seq))
                        return "max_tx_seq: integer expected";
                if (message.total_spent != null && Object.hasOwnProperty.call(message, "total_spent"))
                    if (!$util.isInteger(message.total_spent))
                        return "total_spent: integer expected";
                if (message.flags != null && Object.hasOwnProperty.call(message, "flags"))
                    if (!$util.isInteger(message.flags))
                        return "flags: integer expected";
                if (message.hop_count != null && Object.hasOwnProperty.call(message, "hop_count"))
                    if (!$util.isInteger(message.hop_count))
                        return "hop_count: integer expected";
                if (message.last_tx_hash != null && Object.hasOwnProperty.call(message, "last_tx_hash"))
                    if (!(message.last_tx_hash && typeof message.last_tx_hash.length === "number" || $util.isString(message.last_tx_hash)))
                        return "last_tx_hash: buffer expected";
                return null;
            };

            /**
             * Creates a WalletStateRecord message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.WalletStateRecord
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.WalletStateRecord} WalletStateRecord
             */
            WalletStateRecord.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.WalletStateRecord)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.WalletStateRecord: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.WalletStateRecord();
                if (object.wallet_id_short != null)
                    if (typeof object.wallet_id_short === "string")
                        $util.base64.decode(object.wallet_id_short, message.wallet_id_short = $util.newBuffer($util.base64.length(object.wallet_id_short)), 0);
                    else if (object.wallet_id_short.length >= 0)
                        message.wallet_id_short = object.wallet_id_short;
                if (object.max_tx_seq != null)
                    message.max_tx_seq = object.max_tx_seq >>> 0;
                if (object.total_spent != null)
                    message.total_spent = object.total_spent >>> 0;
                if (object.flags != null)
                    message.flags = object.flags >>> 0;
                if (object.hop_count != null)
                    message.hop_count = object.hop_count >>> 0;
                if (object.last_tx_hash != null)
                    if (typeof object.last_tx_hash === "string")
                        $util.base64.decode(object.last_tx_hash, message.last_tx_hash = $util.newBuffer($util.base64.length(object.last_tx_hash)), 0);
                    else if (object.last_tx_hash.length >= 0)
                        message.last_tx_hash = object.last_tx_hash;
                return message;
            };

            /**
             * Creates a plain object from a WalletStateRecord message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.WalletStateRecord
             * @static
             * @param {mtarcza.v1.WalletStateRecord} message WalletStateRecord
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            WalletStateRecord.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    if (options.bytes === String)
                        object.wallet_id_short = "";
                    else {
                        object.wallet_id_short = [];
                        if (options.bytes !== Array)
                            object.wallet_id_short = $util.newBuffer(object.wallet_id_short);
                    }
                    object.max_tx_seq = 0;
                    object.total_spent = 0;
                    object.flags = 0;
                    object.hop_count = 0;
                    if (options.bytes === String)
                        object.last_tx_hash = "";
                    else {
                        object.last_tx_hash = [];
                        if (options.bytes !== Array)
                            object.last_tx_hash = $util.newBuffer(object.last_tx_hash);
                    }
                }
                if (message.wallet_id_short != null && Object.hasOwnProperty.call(message, "wallet_id_short"))
                    object.wallet_id_short = options.bytes === String ? $util.base64.encode(message.wallet_id_short, 0, message.wallet_id_short.length) : options.bytes === Array ? Array.prototype.slice.call(message.wallet_id_short) : message.wallet_id_short;
                if (message.max_tx_seq != null && Object.hasOwnProperty.call(message, "max_tx_seq"))
                    object.max_tx_seq = message.max_tx_seq;
                if (message.total_spent != null && Object.hasOwnProperty.call(message, "total_spent"))
                    object.total_spent = message.total_spent;
                if (message.flags != null && Object.hasOwnProperty.call(message, "flags"))
                    object.flags = message.flags;
                if (message.hop_count != null && Object.hasOwnProperty.call(message, "hop_count"))
                    object.hop_count = message.hop_count;
                if (message.last_tx_hash != null && Object.hasOwnProperty.call(message, "last_tx_hash"))
                    object.last_tx_hash = options.bytes === String ? $util.base64.encode(message.last_tx_hash, 0, message.last_tx_hash.length) : options.bytes === Array ? Array.prototype.slice.call(message.last_tx_hash) : message.last_tx_hash;
                return object;
            };

            /**
             * Converts this WalletStateRecord to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.WalletStateRecord
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            WalletStateRecord.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for WalletStateRecord
             * @function getTypeUrl
             * @memberof mtarcza.v1.WalletStateRecord
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            WalletStateRecord.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.WalletStateRecord";
            };

            return WalletStateRecord;
        })();

        v1.RxNullifierRecord = (function() {

            /**
             * Properties of a RxNullifierRecord.
             * @memberof mtarcza.v1
             * @interface IRxNullifierRecord
             * @property {Uint8Array|null} [rx_nullifier] RxNullifierRecord rx_nullifier
             * @property {number|null} [hop_count] RxNullifierRecord hop_count
             */

            /**
             * Constructs a new RxNullifierRecord.
             * @memberof mtarcza.v1
             * @classdesc Represents a RxNullifierRecord.
             * @implements IRxNullifierRecord
             * @constructor
             * @param {mtarcza.v1.IRxNullifierRecord=} [properties] Properties to set
             */
            function RxNullifierRecord(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * RxNullifierRecord rx_nullifier.
             * @member {Uint8Array} rx_nullifier
             * @memberof mtarcza.v1.RxNullifierRecord
             * @instance
             */
            RxNullifierRecord.prototype.rx_nullifier = $util.newBuffer([]);

            /**
             * RxNullifierRecord hop_count.
             * @member {number} hop_count
             * @memberof mtarcza.v1.RxNullifierRecord
             * @instance
             */
            RxNullifierRecord.prototype.hop_count = 0;

            /**
             * Creates a new RxNullifierRecord instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.RxNullifierRecord
             * @static
             * @param {mtarcza.v1.IRxNullifierRecord=} [properties] Properties to set
             * @returns {mtarcza.v1.RxNullifierRecord} RxNullifierRecord instance
             */
            RxNullifierRecord.create = function create(properties) {
                return new RxNullifierRecord(properties);
            };

            /**
             * Encodes the specified RxNullifierRecord message. Does not implicitly {@link mtarcza.v1.RxNullifierRecord.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.RxNullifierRecord
             * @static
             * @param {mtarcza.v1.IRxNullifierRecord} message RxNullifierRecord message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            RxNullifierRecord.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.rx_nullifier != null && Object.hasOwnProperty.call(message, "rx_nullifier"))
                    writer.uint32(/* id 1, wireType 2 =*/10).bytes(message.rx_nullifier);
                if (message.hop_count != null && Object.hasOwnProperty.call(message, "hop_count"))
                    writer.uint32(/* id 2, wireType 0 =*/16).uint32(message.hop_count);
                return writer;
            };

            /**
             * Decodes a RxNullifierRecord message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.RxNullifierRecord
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.RxNullifierRecord} RxNullifierRecord
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            RxNullifierRecord.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.RxNullifierRecord();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.rx_nullifier = reader.bytes();
                            break;
                        }
                    case 2: {
                            message.hop_count = reader.uint32();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a RxNullifierRecord message.
             * @function verify
             * @memberof mtarcza.v1.RxNullifierRecord
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            RxNullifierRecord.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.rx_nullifier != null && Object.hasOwnProperty.call(message, "rx_nullifier"))
                    if (!(message.rx_nullifier && typeof message.rx_nullifier.length === "number" || $util.isString(message.rx_nullifier)))
                        return "rx_nullifier: buffer expected";
                if (message.hop_count != null && Object.hasOwnProperty.call(message, "hop_count"))
                    if (!$util.isInteger(message.hop_count))
                        return "hop_count: integer expected";
                return null;
            };

            /**
             * Creates a RxNullifierRecord message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.RxNullifierRecord
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.RxNullifierRecord} RxNullifierRecord
             */
            RxNullifierRecord.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.RxNullifierRecord)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.RxNullifierRecord: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.RxNullifierRecord();
                if (object.rx_nullifier != null)
                    if (typeof object.rx_nullifier === "string")
                        $util.base64.decode(object.rx_nullifier, message.rx_nullifier = $util.newBuffer($util.base64.length(object.rx_nullifier)), 0);
                    else if (object.rx_nullifier.length >= 0)
                        message.rx_nullifier = object.rx_nullifier;
                if (object.hop_count != null)
                    message.hop_count = object.hop_count >>> 0;
                return message;
            };

            /**
             * Creates a plain object from a RxNullifierRecord message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.RxNullifierRecord
             * @static
             * @param {mtarcza.v1.RxNullifierRecord} message RxNullifierRecord
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            RxNullifierRecord.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    if (options.bytes === String)
                        object.rx_nullifier = "";
                    else {
                        object.rx_nullifier = [];
                        if (options.bytes !== Array)
                            object.rx_nullifier = $util.newBuffer(object.rx_nullifier);
                    }
                    object.hop_count = 0;
                }
                if (message.rx_nullifier != null && Object.hasOwnProperty.call(message, "rx_nullifier"))
                    object.rx_nullifier = options.bytes === String ? $util.base64.encode(message.rx_nullifier, 0, message.rx_nullifier.length) : options.bytes === Array ? Array.prototype.slice.call(message.rx_nullifier) : message.rx_nullifier;
                if (message.hop_count != null && Object.hasOwnProperty.call(message, "hop_count"))
                    object.hop_count = message.hop_count;
                return object;
            };

            /**
             * Converts this RxNullifierRecord to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.RxNullifierRecord
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            RxNullifierRecord.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for RxNullifierRecord
             * @function getTypeUrl
             * @memberof mtarcza.v1.RxNullifierRecord
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            RxNullifierRecord.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.RxNullifierRecord";
            };

            return RxNullifierRecord;
        })();

        v1.GossipBatch = (function() {

            /**
             * Properties of a GossipBatch.
             * @memberof mtarcza.v1
             * @interface IGossipBatch
             * @property {number|null} [source_district] GossipBatch source_district
             * @property {Array.<mtarcza.v1.IWalletStateRecord>|null} [wallet_records] GossipBatch wallet_records
             * @property {Array.<mtarcza.v1.IRxNullifierRecord>|null} [rx_records] GossipBatch rx_records
             */

            /**
             * Constructs a new GossipBatch.
             * @memberof mtarcza.v1
             * @classdesc Represents a GossipBatch.
             * @implements IGossipBatch
             * @constructor
             * @param {mtarcza.v1.IGossipBatch=} [properties] Properties to set
             */
            function GossipBatch(properties) {
                this.wallet_records = [];
                this.rx_records = [];
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * GossipBatch source_district.
             * @member {number} source_district
             * @memberof mtarcza.v1.GossipBatch
             * @instance
             */
            GossipBatch.prototype.source_district = 0;

            /**
             * GossipBatch wallet_records.
             * @member {Array.<mtarcza.v1.IWalletStateRecord>} wallet_records
             * @memberof mtarcza.v1.GossipBatch
             * @instance
             */
            GossipBatch.prototype.wallet_records = $util.emptyArray;

            /**
             * GossipBatch rx_records.
             * @member {Array.<mtarcza.v1.IRxNullifierRecord>} rx_records
             * @memberof mtarcza.v1.GossipBatch
             * @instance
             */
            GossipBatch.prototype.rx_records = $util.emptyArray;

            /**
             * Creates a new GossipBatch instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.GossipBatch
             * @static
             * @param {mtarcza.v1.IGossipBatch=} [properties] Properties to set
             * @returns {mtarcza.v1.GossipBatch} GossipBatch instance
             */
            GossipBatch.create = function create(properties) {
                return new GossipBatch(properties);
            };

            /**
             * Encodes the specified GossipBatch message. Does not implicitly {@link mtarcza.v1.GossipBatch.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.GossipBatch
             * @static
             * @param {mtarcza.v1.IGossipBatch} message GossipBatch message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            GossipBatch.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.source_district != null && Object.hasOwnProperty.call(message, "source_district"))
                    writer.uint32(/* id 1, wireType 0 =*/8).uint32(message.source_district);
                if (message.wallet_records != null && message.wallet_records.length)
                    for (let i = 0; i < message.wallet_records.length; ++i)
                        $root.mtarcza.v1.WalletStateRecord.encode(message.wallet_records[i], writer.uint32(/* id 2, wireType 2 =*/18).fork(), q + 1).ldelim();
                if (message.rx_records != null && message.rx_records.length)
                    for (let i = 0; i < message.rx_records.length; ++i)
                        $root.mtarcza.v1.RxNullifierRecord.encode(message.rx_records[i], writer.uint32(/* id 3, wireType 2 =*/26).fork(), q + 1).ldelim();
                return writer;
            };

            /**
             * Decodes a GossipBatch message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.GossipBatch
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.GossipBatch} GossipBatch
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            GossipBatch.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.GossipBatch();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.source_district = reader.uint32();
                            break;
                        }
                    case 2: {
                            if (!(message.wallet_records && message.wallet_records.length))
                                message.wallet_records = [];
                            message.wallet_records.push($root.mtarcza.v1.WalletStateRecord.decode(reader, reader.uint32(), undefined, long + 1));
                            break;
                        }
                    case 3: {
                            if (!(message.rx_records && message.rx_records.length))
                                message.rx_records = [];
                            message.rx_records.push($root.mtarcza.v1.RxNullifierRecord.decode(reader, reader.uint32(), undefined, long + 1));
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a GossipBatch message.
             * @function verify
             * @memberof mtarcza.v1.GossipBatch
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            GossipBatch.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.source_district != null && Object.hasOwnProperty.call(message, "source_district"))
                    if (!$util.isInteger(message.source_district))
                        return "source_district: integer expected";
                if (message.wallet_records != null && Object.hasOwnProperty.call(message, "wallet_records")) {
                    if (!Array.isArray(message.wallet_records))
                        return "wallet_records: array expected";
                    for (let i = 0; i < message.wallet_records.length; ++i) {
                        let error = $root.mtarcza.v1.WalletStateRecord.verify(message.wallet_records[i], long + 1);
                        if (error)
                            return "wallet_records." + error;
                    }
                }
                if (message.rx_records != null && Object.hasOwnProperty.call(message, "rx_records")) {
                    if (!Array.isArray(message.rx_records))
                        return "rx_records: array expected";
                    for (let i = 0; i < message.rx_records.length; ++i) {
                        let error = $root.mtarcza.v1.RxNullifierRecord.verify(message.rx_records[i], long + 1);
                        if (error)
                            return "rx_records." + error;
                    }
                }
                return null;
            };

            /**
             * Creates a GossipBatch message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.GossipBatch
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.GossipBatch} GossipBatch
             */
            GossipBatch.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.GossipBatch)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.GossipBatch: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.GossipBatch();
                if (object.source_district != null)
                    message.source_district = object.source_district >>> 0;
                if (object.wallet_records) {
                    if (!Array.isArray(object.wallet_records))
                        throw TypeError(".mtarcza.v1.GossipBatch.wallet_records: array expected");
                    message.wallet_records = [];
                    for (let i = 0; i < object.wallet_records.length; ++i) {
                        if (!$util.isObject(object.wallet_records[i]))
                            throw TypeError(".mtarcza.v1.GossipBatch.wallet_records: object expected");
                        message.wallet_records[i] = $root.mtarcza.v1.WalletStateRecord.fromObject(object.wallet_records[i], long + 1);
                    }
                }
                if (object.rx_records) {
                    if (!Array.isArray(object.rx_records))
                        throw TypeError(".mtarcza.v1.GossipBatch.rx_records: array expected");
                    message.rx_records = [];
                    for (let i = 0; i < object.rx_records.length; ++i) {
                        if (!$util.isObject(object.rx_records[i]))
                            throw TypeError(".mtarcza.v1.GossipBatch.rx_records: object expected");
                        message.rx_records[i] = $root.mtarcza.v1.RxNullifierRecord.fromObject(object.rx_records[i], long + 1);
                    }
                }
                return message;
            };

            /**
             * Creates a plain object from a GossipBatch message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.GossipBatch
             * @static
             * @param {mtarcza.v1.GossipBatch} message GossipBatch
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            GossipBatch.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.arrays || options.defaults) {
                    object.wallet_records = [];
                    object.rx_records = [];
                }
                if (options.defaults)
                    object.source_district = 0;
                if (message.source_district != null && Object.hasOwnProperty.call(message, "source_district"))
                    object.source_district = message.source_district;
                if (message.wallet_records && message.wallet_records.length) {
                    object.wallet_records = [];
                    for (let j = 0; j < message.wallet_records.length; ++j)
                        object.wallet_records[j] = $root.mtarcza.v1.WalletStateRecord.toObject(message.wallet_records[j], options, q + 1);
                }
                if (message.rx_records && message.rx_records.length) {
                    object.rx_records = [];
                    for (let j = 0; j < message.rx_records.length; ++j)
                        object.rx_records[j] = $root.mtarcza.v1.RxNullifierRecord.toObject(message.rx_records[j], options, q + 1);
                }
                return object;
            };

            /**
             * Converts this GossipBatch to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.GossipBatch
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            GossipBatch.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for GossipBatch
             * @function getTypeUrl
             * @memberof mtarcza.v1.GossipBatch
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            GossipBatch.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.GossipBatch";
            };

            return GossipBatch;
        })();

        v1.PaymentRequest = (function() {

            /**
             * Properties of a PaymentRequest.
             * @memberof mtarcza.v1
             * @interface IPaymentRequest
             * @property {number|null} [merchant_id] PaymentRequest merchant_id
             * @property {Uint8Array|null} [merchant_nonce] PaymentRequest merchant_nonce
             * @property {number|null} [amount_grosze] PaymentRequest amount_grosze
             * @property {mtarcza.v1.ProductCategory|null} [category] PaymentRequest category
             * @property {number|null} [merchant_timestamp_sec] PaymentRequest merchant_timestamp_sec
             */

            /**
             * Constructs a new PaymentRequest.
             * @memberof mtarcza.v1
             * @classdesc Represents a PaymentRequest.
             * @implements IPaymentRequest
             * @constructor
             * @param {mtarcza.v1.IPaymentRequest=} [properties] Properties to set
             */
            function PaymentRequest(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * PaymentRequest merchant_id.
             * @member {number} merchant_id
             * @memberof mtarcza.v1.PaymentRequest
             * @instance
             */
            PaymentRequest.prototype.merchant_id = 0;

            /**
             * PaymentRequest merchant_nonce.
             * @member {Uint8Array} merchant_nonce
             * @memberof mtarcza.v1.PaymentRequest
             * @instance
             */
            PaymentRequest.prototype.merchant_nonce = $util.newBuffer([]);

            /**
             * PaymentRequest amount_grosze.
             * @member {number} amount_grosze
             * @memberof mtarcza.v1.PaymentRequest
             * @instance
             */
            PaymentRequest.prototype.amount_grosze = 0;

            /**
             * PaymentRequest category.
             * @member {mtarcza.v1.ProductCategory} category
             * @memberof mtarcza.v1.PaymentRequest
             * @instance
             */
            PaymentRequest.prototype.category = 0;

            /**
             * PaymentRequest merchant_timestamp_sec.
             * @member {number} merchant_timestamp_sec
             * @memberof mtarcza.v1.PaymentRequest
             * @instance
             */
            PaymentRequest.prototype.merchant_timestamp_sec = $util.Long ? $util.Long.fromBits(0,0,true) : 0;

            /**
             * Creates a new PaymentRequest instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.PaymentRequest
             * @static
             * @param {mtarcza.v1.IPaymentRequest=} [properties] Properties to set
             * @returns {mtarcza.v1.PaymentRequest} PaymentRequest instance
             */
            PaymentRequest.create = function create(properties) {
                return new PaymentRequest(properties);
            };

            /**
             * Encodes the specified PaymentRequest message. Does not implicitly {@link mtarcza.v1.PaymentRequest.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.PaymentRequest
             * @static
             * @param {mtarcza.v1.IPaymentRequest} message PaymentRequest message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            PaymentRequest.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    writer.uint32(/* id 1, wireType 0 =*/8).uint32(message.merchant_id);
                if (message.merchant_nonce != null && Object.hasOwnProperty.call(message, "merchant_nonce"))
                    writer.uint32(/* id 2, wireType 2 =*/18).bytes(message.merchant_nonce);
                if (message.amount_grosze != null && Object.hasOwnProperty.call(message, "amount_grosze"))
                    writer.uint32(/* id 3, wireType 0 =*/24).uint32(message.amount_grosze);
                if (message.category != null && Object.hasOwnProperty.call(message, "category"))
                    writer.uint32(/* id 4, wireType 0 =*/32).int32(message.category);
                if (message.merchant_timestamp_sec != null && Object.hasOwnProperty.call(message, "merchant_timestamp_sec"))
                    writer.uint32(/* id 5, wireType 0 =*/40).uint64(message.merchant_timestamp_sec);
                return writer;
            };

            /**
             * Decodes a PaymentRequest message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.PaymentRequest
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.PaymentRequest} PaymentRequest
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            PaymentRequest.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.PaymentRequest();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.merchant_id = reader.uint32();
                            break;
                        }
                    case 2: {
                            message.merchant_nonce = reader.bytes();
                            break;
                        }
                    case 3: {
                            message.amount_grosze = reader.uint32();
                            break;
                        }
                    case 4: {
                            message.category = reader.int32();
                            break;
                        }
                    case 5: {
                            message.merchant_timestamp_sec = reader.uint64();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a PaymentRequest message.
             * @function verify
             * @memberof mtarcza.v1.PaymentRequest
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            PaymentRequest.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    if (!$util.isInteger(message.merchant_id))
                        return "merchant_id: integer expected";
                if (message.merchant_nonce != null && Object.hasOwnProperty.call(message, "merchant_nonce"))
                    if (!(message.merchant_nonce && typeof message.merchant_nonce.length === "number" || $util.isString(message.merchant_nonce)))
                        return "merchant_nonce: buffer expected";
                if (message.amount_grosze != null && Object.hasOwnProperty.call(message, "amount_grosze"))
                    if (!$util.isInteger(message.amount_grosze))
                        return "amount_grosze: integer expected";
                if (message.category != null && Object.hasOwnProperty.call(message, "category"))
                    switch (message.category) {
                    default:
                        return "category: enum value expected";
                    case 0:
                    case 1:
                    case 2:
                    case 3:
                    case 4:
                        break;
                    }
                if (message.merchant_timestamp_sec != null && Object.hasOwnProperty.call(message, "merchant_timestamp_sec"))
                    if (!$util.isInteger(message.merchant_timestamp_sec) && !(message.merchant_timestamp_sec && $util.isInteger(message.merchant_timestamp_sec.low) && $util.isInteger(message.merchant_timestamp_sec.high)))
                        return "merchant_timestamp_sec: integer|Long expected";
                return null;
            };

            /**
             * Creates a PaymentRequest message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.PaymentRequest
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.PaymentRequest} PaymentRequest
             */
            PaymentRequest.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.PaymentRequest)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.PaymentRequest: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.PaymentRequest();
                if (object.merchant_id != null)
                    message.merchant_id = object.merchant_id >>> 0;
                if (object.merchant_nonce != null)
                    if (typeof object.merchant_nonce === "string")
                        $util.base64.decode(object.merchant_nonce, message.merchant_nonce = $util.newBuffer($util.base64.length(object.merchant_nonce)), 0);
                    else if (object.merchant_nonce.length >= 0)
                        message.merchant_nonce = object.merchant_nonce;
                if (object.amount_grosze != null)
                    message.amount_grosze = object.amount_grosze >>> 0;
                switch (object.category) {
                default:
                    if (typeof object.category === "number") {
                        message.category = object.category;
                        break;
                    }
                    break;
                case "CATEGORY_UNSPECIFIED":
                case 0:
                    message.category = 0;
                    break;
                case "CATEGORY_WATER":
                case 1:
                    message.category = 1;
                    break;
                case "CATEGORY_FOOD":
                case 2:
                    message.category = 2;
                    break;
                case "CATEGORY_MEDICINE":
                case 3:
                    message.category = 3;
                    break;
                case "CATEGORY_PRESCRIPTION":
                case 4:
                    message.category = 4;
                    break;
                }
                if (object.merchant_timestamp_sec != null)
                    if ($util.Long)
                        message.merchant_timestamp_sec = $util.Long.fromValue(object.merchant_timestamp_sec, true);
                    else if (typeof object.merchant_timestamp_sec === "string")
                        message.merchant_timestamp_sec = parseInt(object.merchant_timestamp_sec, 10);
                    else if (typeof object.merchant_timestamp_sec === "number")
                        message.merchant_timestamp_sec = object.merchant_timestamp_sec;
                    else if (typeof object.merchant_timestamp_sec === "object")
                        message.merchant_timestamp_sec = new $util.LongBits(object.merchant_timestamp_sec.low >>> 0, object.merchant_timestamp_sec.high >>> 0).toNumber(true);
                return message;
            };

            /**
             * Creates a plain object from a PaymentRequest message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.PaymentRequest
             * @static
             * @param {mtarcza.v1.PaymentRequest} message PaymentRequest
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            PaymentRequest.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    object.merchant_id = 0;
                    if (options.bytes === String)
                        object.merchant_nonce = "";
                    else {
                        object.merchant_nonce = [];
                        if (options.bytes !== Array)
                            object.merchant_nonce = $util.newBuffer(object.merchant_nonce);
                    }
                    object.amount_grosze = 0;
                    object.category = options.enums === String ? "CATEGORY_UNSPECIFIED" : 0;
                    if ($util.Long) {
                        let long = new $util.Long(0, 0, true);
                        object.merchant_timestamp_sec = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                    } else
                        object.merchant_timestamp_sec = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                }
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    object.merchant_id = message.merchant_id;
                if (message.merchant_nonce != null && Object.hasOwnProperty.call(message, "merchant_nonce"))
                    object.merchant_nonce = options.bytes === String ? $util.base64.encode(message.merchant_nonce, 0, message.merchant_nonce.length) : options.bytes === Array ? Array.prototype.slice.call(message.merchant_nonce) : message.merchant_nonce;
                if (message.amount_grosze != null && Object.hasOwnProperty.call(message, "amount_grosze"))
                    object.amount_grosze = message.amount_grosze;
                if (message.category != null && Object.hasOwnProperty.call(message, "category"))
                    object.category = options.enums === String ? $root.mtarcza.v1.ProductCategory[message.category] === undefined ? message.category : $root.mtarcza.v1.ProductCategory[message.category] : message.category;
                if (message.merchant_timestamp_sec != null && Object.hasOwnProperty.call(message, "merchant_timestamp_sec"))
                    if (typeof BigInt !== "undefined" && options.longs === BigInt)
                        object.merchant_timestamp_sec = typeof message.merchant_timestamp_sec === "number" ? BigInt(message.merchant_timestamp_sec) : $util.Long.fromBits(message.merchant_timestamp_sec.low >>> 0, message.merchant_timestamp_sec.high >>> 0, true).toBigInt();
                    else if (typeof message.merchant_timestamp_sec === "number")
                        object.merchant_timestamp_sec = options.longs === String ? String(message.merchant_timestamp_sec) : message.merchant_timestamp_sec;
                    else
                        object.merchant_timestamp_sec = options.longs === String ? $util.Long.prototype.toString.call(message.merchant_timestamp_sec) : options.longs === Number ? new $util.LongBits(message.merchant_timestamp_sec.low >>> 0, message.merchant_timestamp_sec.high >>> 0).toNumber(true) : message.merchant_timestamp_sec;
                return object;
            };

            /**
             * Converts this PaymentRequest to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.PaymentRequest
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            PaymentRequest.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for PaymentRequest
             * @function getTypeUrl
             * @memberof mtarcza.v1.PaymentRequest
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            PaymentRequest.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.PaymentRequest";
            };

            return PaymentRequest;
        })();

        v1.PaymentReceipt = (function() {

            /**
             * Properties of a PaymentReceipt.
             * @memberof mtarcza.v1
             * @interface IPaymentReceipt
             * @property {mtarcza.v1.ISignedEnvelope|null} [wallet_cert] PaymentReceipt wallet_cert
             * @property {number|null} [merchant_id] PaymentReceipt merchant_id
             * @property {Uint8Array|null} [merchant_nonce] PaymentReceipt merchant_nonce
             * @property {number|null} [amount_grosze] PaymentReceipt amount_grosze
             * @property {number|null} [cumulative_spent_grosze] PaymentReceipt cumulative_spent_grosze
             * @property {mtarcza.v1.ProductCategory|null} [category] PaymentReceipt category
             * @property {number|null} [tx_seq] PaymentReceipt tx_seq
             * @property {Uint8Array|null} [prev_tx_hash] PaymentReceipt prev_tx_hash
             * @property {mtarcza.v1.ISignedEnvelope|null} [prescription_cert] PaymentReceipt prescription_cert
             * @property {number|null} [merchant_timestamp_sec] PaymentReceipt merchant_timestamp_sec
             */

            /**
             * Constructs a new PaymentReceipt.
             * @memberof mtarcza.v1
             * @classdesc Represents a PaymentReceipt.
             * @implements IPaymentReceipt
             * @constructor
             * @param {mtarcza.v1.IPaymentReceipt=} [properties] Properties to set
             */
            function PaymentReceipt(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * PaymentReceipt wallet_cert.
             * @member {mtarcza.v1.ISignedEnvelope|null|undefined} wallet_cert
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.wallet_cert = null;

            /**
             * PaymentReceipt merchant_id.
             * @member {number} merchant_id
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.merchant_id = 0;

            /**
             * PaymentReceipt merchant_nonce.
             * @member {Uint8Array} merchant_nonce
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.merchant_nonce = $util.newBuffer([]);

            /**
             * PaymentReceipt amount_grosze.
             * @member {number} amount_grosze
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.amount_grosze = 0;

            /**
             * PaymentReceipt cumulative_spent_grosze.
             * @member {number} cumulative_spent_grosze
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.cumulative_spent_grosze = 0;

            /**
             * PaymentReceipt category.
             * @member {mtarcza.v1.ProductCategory} category
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.category = 0;

            /**
             * PaymentReceipt tx_seq.
             * @member {number} tx_seq
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.tx_seq = 0;

            /**
             * PaymentReceipt prev_tx_hash.
             * @member {Uint8Array} prev_tx_hash
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.prev_tx_hash = $util.newBuffer([]);

            /**
             * PaymentReceipt prescription_cert.
             * @member {mtarcza.v1.ISignedEnvelope|null|undefined} prescription_cert
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.prescription_cert = null;

            /**
             * PaymentReceipt merchant_timestamp_sec.
             * @member {number} merchant_timestamp_sec
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             */
            PaymentReceipt.prototype.merchant_timestamp_sec = $util.Long ? $util.Long.fromBits(0,0,true) : 0;

            /**
             * Creates a new PaymentReceipt instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.PaymentReceipt
             * @static
             * @param {mtarcza.v1.IPaymentReceipt=} [properties] Properties to set
             * @returns {mtarcza.v1.PaymentReceipt} PaymentReceipt instance
             */
            PaymentReceipt.create = function create(properties) {
                return new PaymentReceipt(properties);
            };

            /**
             * Encodes the specified PaymentReceipt message. Does not implicitly {@link mtarcza.v1.PaymentReceipt.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.PaymentReceipt
             * @static
             * @param {mtarcza.v1.IPaymentReceipt} message PaymentReceipt message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            PaymentReceipt.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.wallet_cert != null && Object.hasOwnProperty.call(message, "wallet_cert"))
                    $root.mtarcza.v1.SignedEnvelope.encode(message.wallet_cert, writer.uint32(/* id 1, wireType 2 =*/10).fork(), q + 1).ldelim();
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    writer.uint32(/* id 2, wireType 0 =*/16).uint32(message.merchant_id);
                if (message.merchant_nonce != null && Object.hasOwnProperty.call(message, "merchant_nonce"))
                    writer.uint32(/* id 3, wireType 2 =*/26).bytes(message.merchant_nonce);
                if (message.amount_grosze != null && Object.hasOwnProperty.call(message, "amount_grosze"))
                    writer.uint32(/* id 4, wireType 0 =*/32).uint32(message.amount_grosze);
                if (message.cumulative_spent_grosze != null && Object.hasOwnProperty.call(message, "cumulative_spent_grosze"))
                    writer.uint32(/* id 5, wireType 0 =*/40).uint32(message.cumulative_spent_grosze);
                if (message.category != null && Object.hasOwnProperty.call(message, "category"))
                    writer.uint32(/* id 6, wireType 0 =*/48).int32(message.category);
                if (message.tx_seq != null && Object.hasOwnProperty.call(message, "tx_seq"))
                    writer.uint32(/* id 7, wireType 0 =*/56).uint32(message.tx_seq);
                if (message.prev_tx_hash != null && Object.hasOwnProperty.call(message, "prev_tx_hash"))
                    writer.uint32(/* id 8, wireType 2 =*/66).bytes(message.prev_tx_hash);
                if (message.prescription_cert != null && Object.hasOwnProperty.call(message, "prescription_cert"))
                    $root.mtarcza.v1.SignedEnvelope.encode(message.prescription_cert, writer.uint32(/* id 9, wireType 2 =*/74).fork(), q + 1).ldelim();
                if (message.merchant_timestamp_sec != null && Object.hasOwnProperty.call(message, "merchant_timestamp_sec"))
                    writer.uint32(/* id 10, wireType 0 =*/80).uint64(message.merchant_timestamp_sec);
                return writer;
            };

            /**
             * Decodes a PaymentReceipt message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.PaymentReceipt
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.PaymentReceipt} PaymentReceipt
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            PaymentReceipt.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.PaymentReceipt();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.wallet_cert = $root.mtarcza.v1.SignedEnvelope.decode(reader, reader.uint32(), undefined, long + 1);
                            break;
                        }
                    case 2: {
                            message.merchant_id = reader.uint32();
                            break;
                        }
                    case 3: {
                            message.merchant_nonce = reader.bytes();
                            break;
                        }
                    case 4: {
                            message.amount_grosze = reader.uint32();
                            break;
                        }
                    case 5: {
                            message.cumulative_spent_grosze = reader.uint32();
                            break;
                        }
                    case 6: {
                            message.category = reader.int32();
                            break;
                        }
                    case 7: {
                            message.tx_seq = reader.uint32();
                            break;
                        }
                    case 8: {
                            message.prev_tx_hash = reader.bytes();
                            break;
                        }
                    case 9: {
                            message.prescription_cert = $root.mtarcza.v1.SignedEnvelope.decode(reader, reader.uint32(), undefined, long + 1);
                            break;
                        }
                    case 10: {
                            message.merchant_timestamp_sec = reader.uint64();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a PaymentReceipt message.
             * @function verify
             * @memberof mtarcza.v1.PaymentReceipt
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            PaymentReceipt.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.wallet_cert != null && Object.hasOwnProperty.call(message, "wallet_cert")) {
                    let error = $root.mtarcza.v1.SignedEnvelope.verify(message.wallet_cert, long + 1);
                    if (error)
                        return "wallet_cert." + error;
                }
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    if (!$util.isInteger(message.merchant_id))
                        return "merchant_id: integer expected";
                if (message.merchant_nonce != null && Object.hasOwnProperty.call(message, "merchant_nonce"))
                    if (!(message.merchant_nonce && typeof message.merchant_nonce.length === "number" || $util.isString(message.merchant_nonce)))
                        return "merchant_nonce: buffer expected";
                if (message.amount_grosze != null && Object.hasOwnProperty.call(message, "amount_grosze"))
                    if (!$util.isInteger(message.amount_grosze))
                        return "amount_grosze: integer expected";
                if (message.cumulative_spent_grosze != null && Object.hasOwnProperty.call(message, "cumulative_spent_grosze"))
                    if (!$util.isInteger(message.cumulative_spent_grosze))
                        return "cumulative_spent_grosze: integer expected";
                if (message.category != null && Object.hasOwnProperty.call(message, "category"))
                    switch (message.category) {
                    default:
                        return "category: enum value expected";
                    case 0:
                    case 1:
                    case 2:
                    case 3:
                    case 4:
                        break;
                    }
                if (message.tx_seq != null && Object.hasOwnProperty.call(message, "tx_seq"))
                    if (!$util.isInteger(message.tx_seq))
                        return "tx_seq: integer expected";
                if (message.prev_tx_hash != null && Object.hasOwnProperty.call(message, "prev_tx_hash"))
                    if (!(message.prev_tx_hash && typeof message.prev_tx_hash.length === "number" || $util.isString(message.prev_tx_hash)))
                        return "prev_tx_hash: buffer expected";
                if (message.prescription_cert != null && Object.hasOwnProperty.call(message, "prescription_cert")) {
                    let error = $root.mtarcza.v1.SignedEnvelope.verify(message.prescription_cert, long + 1);
                    if (error)
                        return "prescription_cert." + error;
                }
                if (message.merchant_timestamp_sec != null && Object.hasOwnProperty.call(message, "merchant_timestamp_sec"))
                    if (!$util.isInteger(message.merchant_timestamp_sec) && !(message.merchant_timestamp_sec && $util.isInteger(message.merchant_timestamp_sec.low) && $util.isInteger(message.merchant_timestamp_sec.high)))
                        return "merchant_timestamp_sec: integer|Long expected";
                return null;
            };

            /**
             * Creates a PaymentReceipt message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.PaymentReceipt
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.PaymentReceipt} PaymentReceipt
             */
            PaymentReceipt.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.PaymentReceipt)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.PaymentReceipt: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.PaymentReceipt();
                if (object.wallet_cert != null) {
                    if (!$util.isObject(object.wallet_cert))
                        throw TypeError(".mtarcza.v1.PaymentReceipt.wallet_cert: object expected");
                    message.wallet_cert = $root.mtarcza.v1.SignedEnvelope.fromObject(object.wallet_cert, long + 1);
                }
                if (object.merchant_id != null)
                    message.merchant_id = object.merchant_id >>> 0;
                if (object.merchant_nonce != null)
                    if (typeof object.merchant_nonce === "string")
                        $util.base64.decode(object.merchant_nonce, message.merchant_nonce = $util.newBuffer($util.base64.length(object.merchant_nonce)), 0);
                    else if (object.merchant_nonce.length >= 0)
                        message.merchant_nonce = object.merchant_nonce;
                if (object.amount_grosze != null)
                    message.amount_grosze = object.amount_grosze >>> 0;
                if (object.cumulative_spent_grosze != null)
                    message.cumulative_spent_grosze = object.cumulative_spent_grosze >>> 0;
                switch (object.category) {
                default:
                    if (typeof object.category === "number") {
                        message.category = object.category;
                        break;
                    }
                    break;
                case "CATEGORY_UNSPECIFIED":
                case 0:
                    message.category = 0;
                    break;
                case "CATEGORY_WATER":
                case 1:
                    message.category = 1;
                    break;
                case "CATEGORY_FOOD":
                case 2:
                    message.category = 2;
                    break;
                case "CATEGORY_MEDICINE":
                case 3:
                    message.category = 3;
                    break;
                case "CATEGORY_PRESCRIPTION":
                case 4:
                    message.category = 4;
                    break;
                }
                if (object.tx_seq != null)
                    message.tx_seq = object.tx_seq >>> 0;
                if (object.prev_tx_hash != null)
                    if (typeof object.prev_tx_hash === "string")
                        $util.base64.decode(object.prev_tx_hash, message.prev_tx_hash = $util.newBuffer($util.base64.length(object.prev_tx_hash)), 0);
                    else if (object.prev_tx_hash.length >= 0)
                        message.prev_tx_hash = object.prev_tx_hash;
                if (object.prescription_cert != null) {
                    if (!$util.isObject(object.prescription_cert))
                        throw TypeError(".mtarcza.v1.PaymentReceipt.prescription_cert: object expected");
                    message.prescription_cert = $root.mtarcza.v1.SignedEnvelope.fromObject(object.prescription_cert, long + 1);
                }
                if (object.merchant_timestamp_sec != null)
                    if ($util.Long)
                        message.merchant_timestamp_sec = $util.Long.fromValue(object.merchant_timestamp_sec, true);
                    else if (typeof object.merchant_timestamp_sec === "string")
                        message.merchant_timestamp_sec = parseInt(object.merchant_timestamp_sec, 10);
                    else if (typeof object.merchant_timestamp_sec === "number")
                        message.merchant_timestamp_sec = object.merchant_timestamp_sec;
                    else if (typeof object.merchant_timestamp_sec === "object")
                        message.merchant_timestamp_sec = new $util.LongBits(object.merchant_timestamp_sec.low >>> 0, object.merchant_timestamp_sec.high >>> 0).toNumber(true);
                return message;
            };

            /**
             * Creates a plain object from a PaymentReceipt message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.PaymentReceipt
             * @static
             * @param {mtarcza.v1.PaymentReceipt} message PaymentReceipt
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            PaymentReceipt.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    object.wallet_cert = null;
                    object.merchant_id = 0;
                    if (options.bytes === String)
                        object.merchant_nonce = "";
                    else {
                        object.merchant_nonce = [];
                        if (options.bytes !== Array)
                            object.merchant_nonce = $util.newBuffer(object.merchant_nonce);
                    }
                    object.amount_grosze = 0;
                    object.cumulative_spent_grosze = 0;
                    object.category = options.enums === String ? "CATEGORY_UNSPECIFIED" : 0;
                    object.tx_seq = 0;
                    if (options.bytes === String)
                        object.prev_tx_hash = "";
                    else {
                        object.prev_tx_hash = [];
                        if (options.bytes !== Array)
                            object.prev_tx_hash = $util.newBuffer(object.prev_tx_hash);
                    }
                    object.prescription_cert = null;
                    if ($util.Long) {
                        let long = new $util.Long(0, 0, true);
                        object.merchant_timestamp_sec = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                    } else
                        object.merchant_timestamp_sec = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                }
                if (message.wallet_cert != null && Object.hasOwnProperty.call(message, "wallet_cert"))
                    object.wallet_cert = $root.mtarcza.v1.SignedEnvelope.toObject(message.wallet_cert, options, q + 1);
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    object.merchant_id = message.merchant_id;
                if (message.merchant_nonce != null && Object.hasOwnProperty.call(message, "merchant_nonce"))
                    object.merchant_nonce = options.bytes === String ? $util.base64.encode(message.merchant_nonce, 0, message.merchant_nonce.length) : options.bytes === Array ? Array.prototype.slice.call(message.merchant_nonce) : message.merchant_nonce;
                if (message.amount_grosze != null && Object.hasOwnProperty.call(message, "amount_grosze"))
                    object.amount_grosze = message.amount_grosze;
                if (message.cumulative_spent_grosze != null && Object.hasOwnProperty.call(message, "cumulative_spent_grosze"))
                    object.cumulative_spent_grosze = message.cumulative_spent_grosze;
                if (message.category != null && Object.hasOwnProperty.call(message, "category"))
                    object.category = options.enums === String ? $root.mtarcza.v1.ProductCategory[message.category] === undefined ? message.category : $root.mtarcza.v1.ProductCategory[message.category] : message.category;
                if (message.tx_seq != null && Object.hasOwnProperty.call(message, "tx_seq"))
                    object.tx_seq = message.tx_seq;
                if (message.prev_tx_hash != null && Object.hasOwnProperty.call(message, "prev_tx_hash"))
                    object.prev_tx_hash = options.bytes === String ? $util.base64.encode(message.prev_tx_hash, 0, message.prev_tx_hash.length) : options.bytes === Array ? Array.prototype.slice.call(message.prev_tx_hash) : message.prev_tx_hash;
                if (message.prescription_cert != null && Object.hasOwnProperty.call(message, "prescription_cert"))
                    object.prescription_cert = $root.mtarcza.v1.SignedEnvelope.toObject(message.prescription_cert, options, q + 1);
                if (message.merchant_timestamp_sec != null && Object.hasOwnProperty.call(message, "merchant_timestamp_sec"))
                    if (typeof BigInt !== "undefined" && options.longs === BigInt)
                        object.merchant_timestamp_sec = typeof message.merchant_timestamp_sec === "number" ? BigInt(message.merchant_timestamp_sec) : $util.Long.fromBits(message.merchant_timestamp_sec.low >>> 0, message.merchant_timestamp_sec.high >>> 0, true).toBigInt();
                    else if (typeof message.merchant_timestamp_sec === "number")
                        object.merchant_timestamp_sec = options.longs === String ? String(message.merchant_timestamp_sec) : message.merchant_timestamp_sec;
                    else
                        object.merchant_timestamp_sec = options.longs === String ? $util.Long.prototype.toString.call(message.merchant_timestamp_sec) : options.longs === Number ? new $util.LongBits(message.merchant_timestamp_sec.low >>> 0, message.merchant_timestamp_sec.high >>> 0).toNumber(true) : message.merchant_timestamp_sec;
                return object;
            };

            /**
             * Converts this PaymentReceipt to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.PaymentReceipt
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            PaymentReceipt.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for PaymentReceipt
             * @function getTypeUrl
             * @memberof mtarcza.v1.PaymentReceipt
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            PaymentReceipt.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.PaymentReceipt";
            };

            return PaymentReceipt;
        })();

        v1.QrFrame = (function() {

            /**
             * Properties of a QrFrame.
             * @memberof mtarcza.v1
             * @interface IQrFrame
             * @property {mtarcza.v1.ISignedEnvelope|null} [primary] QrFrame primary
             * @property {mtarcza.v1.ISignedEnvelope|null} [gossip] QrFrame gossip
             */

            /**
             * Constructs a new QrFrame.
             * @memberof mtarcza.v1
             * @classdesc Represents a QrFrame.
             * @implements IQrFrame
             * @constructor
             * @param {mtarcza.v1.IQrFrame=} [properties] Properties to set
             */
            function QrFrame(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * QrFrame primary.
             * @member {mtarcza.v1.ISignedEnvelope|null|undefined} primary
             * @memberof mtarcza.v1.QrFrame
             * @instance
             */
            QrFrame.prototype.primary = null;

            /**
             * QrFrame gossip.
             * @member {mtarcza.v1.ISignedEnvelope|null|undefined} gossip
             * @memberof mtarcza.v1.QrFrame
             * @instance
             */
            QrFrame.prototype.gossip = null;

            /**
             * Creates a new QrFrame instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.QrFrame
             * @static
             * @param {mtarcza.v1.IQrFrame=} [properties] Properties to set
             * @returns {mtarcza.v1.QrFrame} QrFrame instance
             */
            QrFrame.create = function create(properties) {
                return new QrFrame(properties);
            };

            /**
             * Encodes the specified QrFrame message. Does not implicitly {@link mtarcza.v1.QrFrame.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.QrFrame
             * @static
             * @param {mtarcza.v1.IQrFrame} message QrFrame message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            QrFrame.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.primary != null && Object.hasOwnProperty.call(message, "primary"))
                    $root.mtarcza.v1.SignedEnvelope.encode(message.primary, writer.uint32(/* id 1, wireType 2 =*/10).fork(), q + 1).ldelim();
                if (message.gossip != null && Object.hasOwnProperty.call(message, "gossip"))
                    $root.mtarcza.v1.SignedEnvelope.encode(message.gossip, writer.uint32(/* id 2, wireType 2 =*/18).fork(), q + 1).ldelim();
                return writer;
            };

            /**
             * Decodes a QrFrame message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.QrFrame
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.QrFrame} QrFrame
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            QrFrame.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.QrFrame();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.primary = $root.mtarcza.v1.SignedEnvelope.decode(reader, reader.uint32(), undefined, long + 1);
                            break;
                        }
                    case 2: {
                            message.gossip = $root.mtarcza.v1.SignedEnvelope.decode(reader, reader.uint32(), undefined, long + 1);
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a QrFrame message.
             * @function verify
             * @memberof mtarcza.v1.QrFrame
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            QrFrame.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.primary != null && Object.hasOwnProperty.call(message, "primary")) {
                    let error = $root.mtarcza.v1.SignedEnvelope.verify(message.primary, long + 1);
                    if (error)
                        return "primary." + error;
                }
                if (message.gossip != null && Object.hasOwnProperty.call(message, "gossip")) {
                    let error = $root.mtarcza.v1.SignedEnvelope.verify(message.gossip, long + 1);
                    if (error)
                        return "gossip." + error;
                }
                return null;
            };

            /**
             * Creates a QrFrame message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.QrFrame
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.QrFrame} QrFrame
             */
            QrFrame.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.QrFrame)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.QrFrame: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.QrFrame();
                if (object.primary != null) {
                    if (!$util.isObject(object.primary))
                        throw TypeError(".mtarcza.v1.QrFrame.primary: object expected");
                    message.primary = $root.mtarcza.v1.SignedEnvelope.fromObject(object.primary, long + 1);
                }
                if (object.gossip != null) {
                    if (!$util.isObject(object.gossip))
                        throw TypeError(".mtarcza.v1.QrFrame.gossip: object expected");
                    message.gossip = $root.mtarcza.v1.SignedEnvelope.fromObject(object.gossip, long + 1);
                }
                return message;
            };

            /**
             * Creates a plain object from a QrFrame message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.QrFrame
             * @static
             * @param {mtarcza.v1.QrFrame} message QrFrame
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            QrFrame.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    object.primary = null;
                    object.gossip = null;
                }
                if (message.primary != null && Object.hasOwnProperty.call(message, "primary"))
                    object.primary = $root.mtarcza.v1.SignedEnvelope.toObject(message.primary, options, q + 1);
                if (message.gossip != null && Object.hasOwnProperty.call(message, "gossip"))
                    object.gossip = $root.mtarcza.v1.SignedEnvelope.toObject(message.gossip, options, q + 1);
                return object;
            };

            /**
             * Converts this QrFrame to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.QrFrame
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            QrFrame.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for QrFrame
             * @function getTypeUrl
             * @memberof mtarcza.v1.QrFrame
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            QrFrame.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.QrFrame";
            };

            return QrFrame;
        })();

        v1.DistrictFlowEdge = (function() {

            /**
             * Properties of a DistrictFlowEdge.
             * @memberof mtarcza.v1
             * @interface IDistrictFlowEdge
             * @property {number|null} [from_district] DistrictFlowEdge from_district
             * @property {number|null} [to_district] DistrictFlowEdge to_district
             * @property {number|null} [crossing_count] DistrictFlowEdge crossing_count
             */

            /**
             * Constructs a new DistrictFlowEdge.
             * @memberof mtarcza.v1
             * @classdesc Represents a DistrictFlowEdge.
             * @implements IDistrictFlowEdge
             * @constructor
             * @param {mtarcza.v1.IDistrictFlowEdge=} [properties] Properties to set
             */
            function DistrictFlowEdge(properties) {
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * DistrictFlowEdge from_district.
             * @member {number} from_district
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @instance
             */
            DistrictFlowEdge.prototype.from_district = 0;

            /**
             * DistrictFlowEdge to_district.
             * @member {number} to_district
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @instance
             */
            DistrictFlowEdge.prototype.to_district = 0;

            /**
             * DistrictFlowEdge crossing_count.
             * @member {number} crossing_count
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @instance
             */
            DistrictFlowEdge.prototype.crossing_count = 0;

            /**
             * Creates a new DistrictFlowEdge instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @static
             * @param {mtarcza.v1.IDistrictFlowEdge=} [properties] Properties to set
             * @returns {mtarcza.v1.DistrictFlowEdge} DistrictFlowEdge instance
             */
            DistrictFlowEdge.create = function create(properties) {
                return new DistrictFlowEdge(properties);
            };

            /**
             * Encodes the specified DistrictFlowEdge message. Does not implicitly {@link mtarcza.v1.DistrictFlowEdge.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @static
             * @param {mtarcza.v1.IDistrictFlowEdge} message DistrictFlowEdge message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            DistrictFlowEdge.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.from_district != null && Object.hasOwnProperty.call(message, "from_district"))
                    writer.uint32(/* id 1, wireType 0 =*/8).uint32(message.from_district);
                if (message.to_district != null && Object.hasOwnProperty.call(message, "to_district"))
                    writer.uint32(/* id 2, wireType 0 =*/16).uint32(message.to_district);
                if (message.crossing_count != null && Object.hasOwnProperty.call(message, "crossing_count"))
                    writer.uint32(/* id 3, wireType 0 =*/24).uint32(message.crossing_count);
                return writer;
            };

            /**
             * Decodes a DistrictFlowEdge message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.DistrictFlowEdge} DistrictFlowEdge
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            DistrictFlowEdge.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.DistrictFlowEdge();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.from_district = reader.uint32();
                            break;
                        }
                    case 2: {
                            message.to_district = reader.uint32();
                            break;
                        }
                    case 3: {
                            message.crossing_count = reader.uint32();
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a DistrictFlowEdge message.
             * @function verify
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            DistrictFlowEdge.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.from_district != null && Object.hasOwnProperty.call(message, "from_district"))
                    if (!$util.isInteger(message.from_district))
                        return "from_district: integer expected";
                if (message.to_district != null && Object.hasOwnProperty.call(message, "to_district"))
                    if (!$util.isInteger(message.to_district))
                        return "to_district: integer expected";
                if (message.crossing_count != null && Object.hasOwnProperty.call(message, "crossing_count"))
                    if (!$util.isInteger(message.crossing_count))
                        return "crossing_count: integer expected";
                return null;
            };

            /**
             * Creates a DistrictFlowEdge message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.DistrictFlowEdge} DistrictFlowEdge
             */
            DistrictFlowEdge.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.DistrictFlowEdge)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.DistrictFlowEdge: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.DistrictFlowEdge();
                if (object.from_district != null)
                    message.from_district = object.from_district >>> 0;
                if (object.to_district != null)
                    message.to_district = object.to_district >>> 0;
                if (object.crossing_count != null)
                    message.crossing_count = object.crossing_count >>> 0;
                return message;
            };

            /**
             * Creates a plain object from a DistrictFlowEdge message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @static
             * @param {mtarcza.v1.DistrictFlowEdge} message DistrictFlowEdge
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            DistrictFlowEdge.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    object.from_district = 0;
                    object.to_district = 0;
                    object.crossing_count = 0;
                }
                if (message.from_district != null && Object.hasOwnProperty.call(message, "from_district"))
                    object.from_district = message.from_district;
                if (message.to_district != null && Object.hasOwnProperty.call(message, "to_district"))
                    object.to_district = message.to_district;
                if (message.crossing_count != null && Object.hasOwnProperty.call(message, "crossing_count"))
                    object.crossing_count = message.crossing_count;
                return object;
            };

            /**
             * Converts this DistrictFlowEdge to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            DistrictFlowEdge.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for DistrictFlowEdge
             * @function getTypeUrl
             * @memberof mtarcza.v1.DistrictFlowEdge
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            DistrictFlowEdge.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.DistrictFlowEdge";
            };

            return DistrictFlowEdge;
        })();

        v1.SyncUpload = (function() {

            /**
             * Properties of a SyncUpload.
             * @memberof mtarcza.v1
             * @interface ISyncUpload
             * @property {number|null} [merchant_id] SyncUpload merchant_id
             * @property {number|null} [district_id] SyncUpload district_id
             * @property {Array.<mtarcza.v1.ISignedEnvelope>|null} [receipts] SyncUpload receipts
             * @property {Array.<mtarcza.v1.IDistrictFlowEdge>|null} [flows] SyncUpload flows
             * @property {Array.<Uint8Array>|null} [rejected_tx_hashes] SyncUpload rejected_tx_hashes
             */

            /**
             * Constructs a new SyncUpload.
             * @memberof mtarcza.v1
             * @classdesc Represents a SyncUpload.
             * @implements ISyncUpload
             * @constructor
             * @param {mtarcza.v1.ISyncUpload=} [properties] Properties to set
             */
            function SyncUpload(properties) {
                this.receipts = [];
                this.flows = [];
                this.rejected_tx_hashes = [];
                if (properties)
                    for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            }

            /**
             * SyncUpload merchant_id.
             * @member {number} merchant_id
             * @memberof mtarcza.v1.SyncUpload
             * @instance
             */
            SyncUpload.prototype.merchant_id = 0;

            /**
             * SyncUpload district_id.
             * @member {number} district_id
             * @memberof mtarcza.v1.SyncUpload
             * @instance
             */
            SyncUpload.prototype.district_id = 0;

            /**
             * SyncUpload receipts.
             * @member {Array.<mtarcza.v1.ISignedEnvelope>} receipts
             * @memberof mtarcza.v1.SyncUpload
             * @instance
             */
            SyncUpload.prototype.receipts = $util.emptyArray;

            /**
             * SyncUpload flows.
             * @member {Array.<mtarcza.v1.IDistrictFlowEdge>} flows
             * @memberof mtarcza.v1.SyncUpload
             * @instance
             */
            SyncUpload.prototype.flows = $util.emptyArray;

            /**
             * SyncUpload rejected_tx_hashes.
             * @member {Array.<Uint8Array>} rejected_tx_hashes
             * @memberof mtarcza.v1.SyncUpload
             * @instance
             */
            SyncUpload.prototype.rejected_tx_hashes = $util.emptyArray;

            /**
             * Creates a new SyncUpload instance using the specified properties.
             * @function create
             * @memberof mtarcza.v1.SyncUpload
             * @static
             * @param {mtarcza.v1.ISyncUpload=} [properties] Properties to set
             * @returns {mtarcza.v1.SyncUpload} SyncUpload instance
             */
            SyncUpload.create = function create(properties) {
                return new SyncUpload(properties);
            };

            /**
             * Encodes the specified SyncUpload message. Does not implicitly {@link mtarcza.v1.SyncUpload.verify|verify} messages.
             * @function encode
             * @memberof mtarcza.v1.SyncUpload
             * @static
             * @param {mtarcza.v1.ISyncUpload} message SyncUpload message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            SyncUpload.encode = function encode(message, writer, q) {
                if (!writer)
                    writer = $Writer.create();
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    writer.uint32(/* id 1, wireType 0 =*/8).uint32(message.merchant_id);
                if (message.district_id != null && Object.hasOwnProperty.call(message, "district_id"))
                    writer.uint32(/* id 2, wireType 0 =*/16).uint32(message.district_id);
                if (message.receipts != null && message.receipts.length)
                    for (let i = 0; i < message.receipts.length; ++i)
                        $root.mtarcza.v1.SignedEnvelope.encode(message.receipts[i], writer.uint32(/* id 3, wireType 2 =*/26).fork(), q + 1).ldelim();
                if (message.flows != null && message.flows.length)
                    for (let i = 0; i < message.flows.length; ++i)
                        $root.mtarcza.v1.DistrictFlowEdge.encode(message.flows[i], writer.uint32(/* id 4, wireType 2 =*/34).fork(), q + 1).ldelim();
                if (message.rejected_tx_hashes != null && message.rejected_tx_hashes.length)
                    for (let i = 0; i < message.rejected_tx_hashes.length; ++i)
                        writer.uint32(/* id 5, wireType 2 =*/42).bytes(message.rejected_tx_hashes[i]);
                return writer;
            };

            /**
             * Decodes a SyncUpload message from the specified reader or buffer.
             * @function decode
             * @memberof mtarcza.v1.SyncUpload
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {mtarcza.v1.SyncUpload} SyncUpload
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            SyncUpload.decode = function decode(reader, length, error, long) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (long === undefined)
                    long = 0;
                if (long > $Reader.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let end, message;
                if (length === undefined)
                    end = reader.len;
                else {
                    end = reader.pos + length;
                    if (end > reader.len)
                        throw RangeError("index out of range");
                    length = reader.len;
                    reader.len = end;
                }
                message = new $root.mtarcza.v1.SyncUpload();
                while (reader.pos < end) {
                    let tag = reader.uint32();
                    if (tag === error)
                        break;
                    switch (tag >>> 3) {
                    case 1: {
                            message.merchant_id = reader.uint32();
                            break;
                        }
                    case 2: {
                            message.district_id = reader.uint32();
                            break;
                        }
                    case 3: {
                            if (!(message.receipts && message.receipts.length))
                                message.receipts = [];
                            message.receipts.push($root.mtarcza.v1.SignedEnvelope.decode(reader, reader.uint32(), undefined, long + 1));
                            break;
                        }
                    case 4: {
                            if (!(message.flows && message.flows.length))
                                message.flows = [];
                            message.flows.push($root.mtarcza.v1.DistrictFlowEdge.decode(reader, reader.uint32(), undefined, long + 1));
                            break;
                        }
                    case 5: {
                            if (!(message.rejected_tx_hashes && message.rejected_tx_hashes.length))
                                message.rejected_tx_hashes = [];
                            message.rejected_tx_hashes.push(reader.bytes());
                            break;
                        }
                    default:
                        reader.skipType(tag & 7, long);
                        break;
                    }
                }
                if (length !== undefined) {
                    if (reader.pos !== end)
                        throw RangeError("index out of range");
                    reader.len = length;
                }
                return message;
            };

            /**
             * Verifies a SyncUpload message.
             * @function verify
             * @memberof mtarcza.v1.SyncUpload
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            SyncUpload.verify = function verify(message, long) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    return "maximum nesting depth exceeded";
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    if (!$util.isInteger(message.merchant_id))
                        return "merchant_id: integer expected";
                if (message.district_id != null && Object.hasOwnProperty.call(message, "district_id"))
                    if (!$util.isInteger(message.district_id))
                        return "district_id: integer expected";
                if (message.receipts != null && Object.hasOwnProperty.call(message, "receipts")) {
                    if (!Array.isArray(message.receipts))
                        return "receipts: array expected";
                    for (let i = 0; i < message.receipts.length; ++i) {
                        let error = $root.mtarcza.v1.SignedEnvelope.verify(message.receipts[i], long + 1);
                        if (error)
                            return "receipts." + error;
                    }
                }
                if (message.flows != null && Object.hasOwnProperty.call(message, "flows")) {
                    if (!Array.isArray(message.flows))
                        return "flows: array expected";
                    for (let i = 0; i < message.flows.length; ++i) {
                        let error = $root.mtarcza.v1.DistrictFlowEdge.verify(message.flows[i], long + 1);
                        if (error)
                            return "flows." + error;
                    }
                }
                if (message.rejected_tx_hashes != null && Object.hasOwnProperty.call(message, "rejected_tx_hashes")) {
                    if (!Array.isArray(message.rejected_tx_hashes))
                        return "rejected_tx_hashes: array expected";
                    for (let i = 0; i < message.rejected_tx_hashes.length; ++i)
                        if (!(message.rejected_tx_hashes[i] && typeof message.rejected_tx_hashes[i].length === "number" || $util.isString(message.rejected_tx_hashes[i])))
                            return "rejected_tx_hashes: buffer[] expected";
                }
                return null;
            };

            /**
             * Creates a SyncUpload message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof mtarcza.v1.SyncUpload
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {mtarcza.v1.SyncUpload} SyncUpload
             */
            SyncUpload.fromObject = function fromObject(object, long) {
                if (object instanceof $root.mtarcza.v1.SyncUpload)
                    return object;
                if (!$util.isObject(object))
                    throw TypeError(".mtarcza.v1.SyncUpload: object expected");
                if (long === undefined)
                    long = 0;
                if (long > $util.recursionLimit)
                    throw Error("maximum nesting depth exceeded");
                let message = new $root.mtarcza.v1.SyncUpload();
                if (object.merchant_id != null)
                    message.merchant_id = object.merchant_id >>> 0;
                if (object.district_id != null)
                    message.district_id = object.district_id >>> 0;
                if (object.receipts) {
                    if (!Array.isArray(object.receipts))
                        throw TypeError(".mtarcza.v1.SyncUpload.receipts: array expected");
                    message.receipts = [];
                    for (let i = 0; i < object.receipts.length; ++i) {
                        if (!$util.isObject(object.receipts[i]))
                            throw TypeError(".mtarcza.v1.SyncUpload.receipts: object expected");
                        message.receipts[i] = $root.mtarcza.v1.SignedEnvelope.fromObject(object.receipts[i], long + 1);
                    }
                }
                if (object.flows) {
                    if (!Array.isArray(object.flows))
                        throw TypeError(".mtarcza.v1.SyncUpload.flows: array expected");
                    message.flows = [];
                    for (let i = 0; i < object.flows.length; ++i) {
                        if (!$util.isObject(object.flows[i]))
                            throw TypeError(".mtarcza.v1.SyncUpload.flows: object expected");
                        message.flows[i] = $root.mtarcza.v1.DistrictFlowEdge.fromObject(object.flows[i], long + 1);
                    }
                }
                if (object.rejected_tx_hashes) {
                    if (!Array.isArray(object.rejected_tx_hashes))
                        throw TypeError(".mtarcza.v1.SyncUpload.rejected_tx_hashes: array expected");
                    message.rejected_tx_hashes = [];
                    for (let i = 0; i < object.rejected_tx_hashes.length; ++i)
                        if (typeof object.rejected_tx_hashes[i] === "string")
                            $util.base64.decode(object.rejected_tx_hashes[i], message.rejected_tx_hashes[i] = $util.newBuffer($util.base64.length(object.rejected_tx_hashes[i])), 0);
                        else if (object.rejected_tx_hashes[i].length >= 0)
                            message.rejected_tx_hashes[i] = object.rejected_tx_hashes[i];
                }
                return message;
            };

            /**
             * Creates a plain object from a SyncUpload message. Also converts values to other types if specified.
             * @function toObject
             * @memberof mtarcza.v1.SyncUpload
             * @static
             * @param {mtarcza.v1.SyncUpload} message SyncUpload
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            SyncUpload.toObject = function toObject(message, options, q) {
                if (!options)
                    options = {};
                if (q === undefined)
                    q = 0;
                if (q > $util.recursionLimit)
                    throw Error("max depth exceeded");
                let object = {};
                if (options.arrays || options.defaults) {
                    object.receipts = [];
                    object.flows = [];
                    object.rejected_tx_hashes = [];
                }
                if (options.defaults) {
                    object.merchant_id = 0;
                    object.district_id = 0;
                }
                if (message.merchant_id != null && Object.hasOwnProperty.call(message, "merchant_id"))
                    object.merchant_id = message.merchant_id;
                if (message.district_id != null && Object.hasOwnProperty.call(message, "district_id"))
                    object.district_id = message.district_id;
                if (message.receipts && message.receipts.length) {
                    object.receipts = [];
                    for (let j = 0; j < message.receipts.length; ++j)
                        object.receipts[j] = $root.mtarcza.v1.SignedEnvelope.toObject(message.receipts[j], options, q + 1);
                }
                if (message.flows && message.flows.length) {
                    object.flows = [];
                    for (let j = 0; j < message.flows.length; ++j)
                        object.flows[j] = $root.mtarcza.v1.DistrictFlowEdge.toObject(message.flows[j], options, q + 1);
                }
                if (message.rejected_tx_hashes && message.rejected_tx_hashes.length) {
                    object.rejected_tx_hashes = [];
                    for (let j = 0; j < message.rejected_tx_hashes.length; ++j)
                        object.rejected_tx_hashes[j] = options.bytes === String ? $util.base64.encode(message.rejected_tx_hashes[j], 0, message.rejected_tx_hashes[j].length) : options.bytes === Array ? Array.prototype.slice.call(message.rejected_tx_hashes[j]) : message.rejected_tx_hashes[j];
                }
                return object;
            };

            /**
             * Converts this SyncUpload to JSON.
             * @function toJSON
             * @memberof mtarcza.v1.SyncUpload
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            SyncUpload.prototype.toJSON = function toJSON() {
                return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the default type url for SyncUpload
             * @function getTypeUrl
             * @memberof mtarcza.v1.SyncUpload
             * @static
             * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns {string} The default type url
             */
            SyncUpload.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                if (typeUrlPrefix === undefined) {
                    typeUrlPrefix = "type.googleapis.com";
                }
                return typeUrlPrefix + "/mtarcza.v1.SyncUpload";
            };

            return SyncUpload;
        })();

        return v1;
    })();

    return mtarcza;
})();

export { $root as default };
