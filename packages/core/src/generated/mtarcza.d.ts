import * as $protobuf from "protobufjs";
import Long = require("long");
/** Namespace mtarcza. */
export namespace mtarcza {

    /** Namespace v1. */
    namespace v1 {

        /** ProductCategory enum. */
        enum ProductCategory {
            CATEGORY_UNSPECIFIED = 0,
            CATEGORY_WATER = 1,
            CATEGORY_FOOD = 2,
            CATEGORY_MEDICINE = 3,
            CATEGORY_PRESCRIPTION = 4
        }

        /** PayloadType enum. */
        enum PayloadType {
            PAYLOAD_UNSPECIFIED = 0,
            PAYLOAD_WALLET_CERT = 1,
            PAYLOAD_RX_CERT = 2,
            PAYLOAD_GOSSIP_BATCH = 3,
            PAYLOAD_PAYMENT_REQUEST = 4,
            PAYLOAD_PAYMENT_RECEIPT = 5,
            PAYLOAD_SYNC_UPLOAD = 6
        }

        /** Properties of a SignedEnvelope. */
        interface ISignedEnvelope {

            /** SignedEnvelope payload_type */
            payload_type?: (mtarcza.v1.PayloadType|null);

            /** SignedEnvelope signer_id */
            signer_id?: (number|null);

            /** SignedEnvelope signer_pubkey */
            signer_pubkey?: (Uint8Array|null);

            /** SignedEnvelope payload */
            payload?: (Uint8Array|null);

            /** SignedEnvelope signature */
            signature?: (Uint8Array|null);
        }

        /** Represents a SignedEnvelope. */
        class SignedEnvelope implements ISignedEnvelope {

            /**
             * Constructs a new SignedEnvelope.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.ISignedEnvelope);

            /** SignedEnvelope payload_type. */
            public payload_type: mtarcza.v1.PayloadType;

            /** SignedEnvelope signer_id. */
            public signer_id: number;

            /** SignedEnvelope signer_pubkey. */
            public signer_pubkey: Uint8Array;

            /** SignedEnvelope payload. */
            public payload: Uint8Array;

            /** SignedEnvelope signature. */
            public signature: Uint8Array;

            /**
             * Creates a new SignedEnvelope instance using the specified properties.
             * @param [properties] Properties to set
             * @returns SignedEnvelope instance
             */
            public static create(properties?: mtarcza.v1.ISignedEnvelope): mtarcza.v1.SignedEnvelope;

            /**
             * Encodes the specified SignedEnvelope message. Does not implicitly {@link mtarcza.v1.SignedEnvelope.verify|verify} messages.
             * @param message SignedEnvelope message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.ISignedEnvelope, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a SignedEnvelope message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns SignedEnvelope
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.SignedEnvelope;

            /**
             * Verifies a SignedEnvelope message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a SignedEnvelope message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns SignedEnvelope
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.SignedEnvelope;

            /**
             * Creates a plain object from a SignedEnvelope message. Also converts values to other types if specified.
             * @param message SignedEnvelope
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.SignedEnvelope, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this SignedEnvelope to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for SignedEnvelope
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a WalletCertificate. */
        interface IWalletCertificate {

            /** WalletCertificate wallet_id */
            wallet_id?: (Uint8Array|null);

            /** WalletCertificate client_pubkey */
            client_pubkey?: (Uint8Array|null);

            /** WalletCertificate max_total_grosze */
            max_total_grosze?: (number|null);

            /** WalletCertificate max_tx_grosze */
            max_tx_grosze?: (number|null);

            /** WalletCertificate valid_until_sec */
            valid_until_sec?: (number|null);

            /** WalletCertificate tier */
            tier?: (number|null);
        }

        /** Represents a WalletCertificate. */
        class WalletCertificate implements IWalletCertificate {

            /**
             * Constructs a new WalletCertificate.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IWalletCertificate);

            /** WalletCertificate wallet_id. */
            public wallet_id: Uint8Array;

            /** WalletCertificate client_pubkey. */
            public client_pubkey: Uint8Array;

            /** WalletCertificate max_total_grosze. */
            public max_total_grosze: number;

            /** WalletCertificate max_tx_grosze. */
            public max_tx_grosze: number;

            /** WalletCertificate valid_until_sec. */
            public valid_until_sec: number;

            /** WalletCertificate tier. */
            public tier: number;

            /**
             * Creates a new WalletCertificate instance using the specified properties.
             * @param [properties] Properties to set
             * @returns WalletCertificate instance
             */
            public static create(properties?: mtarcza.v1.IWalletCertificate): mtarcza.v1.WalletCertificate;

            /**
             * Encodes the specified WalletCertificate message. Does not implicitly {@link mtarcza.v1.WalletCertificate.verify|verify} messages.
             * @param message WalletCertificate message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IWalletCertificate, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a WalletCertificate message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns WalletCertificate
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.WalletCertificate;

            /**
             * Verifies a WalletCertificate message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a WalletCertificate message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns WalletCertificate
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.WalletCertificate;

            /**
             * Creates a plain object from a WalletCertificate message. Also converts values to other types if specified.
             * @param message WalletCertificate
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.WalletCertificate, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this WalletCertificate to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for WalletCertificate
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a PrescriptionCertificate. */
        interface IPrescriptionCertificate {

            /** PrescriptionCertificate prescription_id */
            prescription_id?: (string|null);

            /** PrescriptionCertificate salt */
            salt?: (Uint8Array|null);

            /** PrescriptionCertificate drug_label */
            drug_label?: (string|null);

            /** PrescriptionCertificate valid_until_sec */
            valid_until_sec?: (number|null);
        }

        /** Represents a PrescriptionCertificate. */
        class PrescriptionCertificate implements IPrescriptionCertificate {

            /**
             * Constructs a new PrescriptionCertificate.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IPrescriptionCertificate);

            /** PrescriptionCertificate prescription_id. */
            public prescription_id: string;

            /** PrescriptionCertificate salt. */
            public salt: Uint8Array;

            /** PrescriptionCertificate drug_label. */
            public drug_label: string;

            /** PrescriptionCertificate valid_until_sec. */
            public valid_until_sec: number;

            /**
             * Creates a new PrescriptionCertificate instance using the specified properties.
             * @param [properties] Properties to set
             * @returns PrescriptionCertificate instance
             */
            public static create(properties?: mtarcza.v1.IPrescriptionCertificate): mtarcza.v1.PrescriptionCertificate;

            /**
             * Encodes the specified PrescriptionCertificate message. Does not implicitly {@link mtarcza.v1.PrescriptionCertificate.verify|verify} messages.
             * @param message PrescriptionCertificate message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IPrescriptionCertificate, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a PrescriptionCertificate message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns PrescriptionCertificate
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.PrescriptionCertificate;

            /**
             * Verifies a PrescriptionCertificate message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a PrescriptionCertificate message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns PrescriptionCertificate
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.PrescriptionCertificate;

            /**
             * Creates a plain object from a PrescriptionCertificate message. Also converts values to other types if specified.
             * @param message PrescriptionCertificate
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.PrescriptionCertificate, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this PrescriptionCertificate to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for PrescriptionCertificate
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a WalletStateRecord. */
        interface IWalletStateRecord {

            /** WalletStateRecord wallet_id_short */
            wallet_id_short?: (Uint8Array|null);

            /** WalletStateRecord max_tx_seq */
            max_tx_seq?: (number|null);

            /** WalletStateRecord total_spent */
            total_spent?: (number|null);

            /** WalletStateRecord flags */
            flags?: (number|null);

            /** WalletStateRecord hop_count */
            hop_count?: (number|null);

            /** WalletStateRecord last_tx_hash */
            last_tx_hash?: (Uint8Array|null);
        }

        /** Represents a WalletStateRecord. */
        class WalletStateRecord implements IWalletStateRecord {

            /**
             * Constructs a new WalletStateRecord.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IWalletStateRecord);

            /** WalletStateRecord wallet_id_short. */
            public wallet_id_short: Uint8Array;

            /** WalletStateRecord max_tx_seq. */
            public max_tx_seq: number;

            /** WalletStateRecord total_spent. */
            public total_spent: number;

            /** WalletStateRecord flags. */
            public flags: number;

            /** WalletStateRecord hop_count. */
            public hop_count: number;

            /** WalletStateRecord last_tx_hash. */
            public last_tx_hash: Uint8Array;

            /**
             * Creates a new WalletStateRecord instance using the specified properties.
             * @param [properties] Properties to set
             * @returns WalletStateRecord instance
             */
            public static create(properties?: mtarcza.v1.IWalletStateRecord): mtarcza.v1.WalletStateRecord;

            /**
             * Encodes the specified WalletStateRecord message. Does not implicitly {@link mtarcza.v1.WalletStateRecord.verify|verify} messages.
             * @param message WalletStateRecord message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IWalletStateRecord, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a WalletStateRecord message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns WalletStateRecord
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.WalletStateRecord;

            /**
             * Verifies a WalletStateRecord message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a WalletStateRecord message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns WalletStateRecord
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.WalletStateRecord;

            /**
             * Creates a plain object from a WalletStateRecord message. Also converts values to other types if specified.
             * @param message WalletStateRecord
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.WalletStateRecord, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this WalletStateRecord to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for WalletStateRecord
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a RxNullifierRecord. */
        interface IRxNullifierRecord {

            /** RxNullifierRecord rx_nullifier */
            rx_nullifier?: (Uint8Array|null);

            /** RxNullifierRecord hop_count */
            hop_count?: (number|null);
        }

        /** Represents a RxNullifierRecord. */
        class RxNullifierRecord implements IRxNullifierRecord {

            /**
             * Constructs a new RxNullifierRecord.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IRxNullifierRecord);

            /** RxNullifierRecord rx_nullifier. */
            public rx_nullifier: Uint8Array;

            /** RxNullifierRecord hop_count. */
            public hop_count: number;

            /**
             * Creates a new RxNullifierRecord instance using the specified properties.
             * @param [properties] Properties to set
             * @returns RxNullifierRecord instance
             */
            public static create(properties?: mtarcza.v1.IRxNullifierRecord): mtarcza.v1.RxNullifierRecord;

            /**
             * Encodes the specified RxNullifierRecord message. Does not implicitly {@link mtarcza.v1.RxNullifierRecord.verify|verify} messages.
             * @param message RxNullifierRecord message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IRxNullifierRecord, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a RxNullifierRecord message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns RxNullifierRecord
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.RxNullifierRecord;

            /**
             * Verifies a RxNullifierRecord message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a RxNullifierRecord message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns RxNullifierRecord
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.RxNullifierRecord;

            /**
             * Creates a plain object from a RxNullifierRecord message. Also converts values to other types if specified.
             * @param message RxNullifierRecord
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.RxNullifierRecord, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this RxNullifierRecord to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for RxNullifierRecord
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a GossipBatch. */
        interface IGossipBatch {

            /** GossipBatch source_district */
            source_district?: (number|null);

            /** GossipBatch wallet_records */
            wallet_records?: (mtarcza.v1.IWalletStateRecord[]|null);

            /** GossipBatch rx_records */
            rx_records?: (mtarcza.v1.IRxNullifierRecord[]|null);
        }

        /** Represents a GossipBatch. */
        class GossipBatch implements IGossipBatch {

            /**
             * Constructs a new GossipBatch.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IGossipBatch);

            /** GossipBatch source_district. */
            public source_district: number;

            /** GossipBatch wallet_records. */
            public wallet_records: mtarcza.v1.IWalletStateRecord[];

            /** GossipBatch rx_records. */
            public rx_records: mtarcza.v1.IRxNullifierRecord[];

            /**
             * Creates a new GossipBatch instance using the specified properties.
             * @param [properties] Properties to set
             * @returns GossipBatch instance
             */
            public static create(properties?: mtarcza.v1.IGossipBatch): mtarcza.v1.GossipBatch;

            /**
             * Encodes the specified GossipBatch message. Does not implicitly {@link mtarcza.v1.GossipBatch.verify|verify} messages.
             * @param message GossipBatch message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IGossipBatch, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a GossipBatch message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns GossipBatch
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.GossipBatch;

            /**
             * Verifies a GossipBatch message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a GossipBatch message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns GossipBatch
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.GossipBatch;

            /**
             * Creates a plain object from a GossipBatch message. Also converts values to other types if specified.
             * @param message GossipBatch
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.GossipBatch, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this GossipBatch to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for GossipBatch
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a PaymentRequest. */
        interface IPaymentRequest {

            /** PaymentRequest merchant_id */
            merchant_id?: (number|null);

            /** PaymentRequest merchant_nonce */
            merchant_nonce?: (Uint8Array|null);

            /** PaymentRequest amount_grosze */
            amount_grosze?: (number|null);

            /** PaymentRequest category */
            category?: (mtarcza.v1.ProductCategory|null);

            /** PaymentRequest merchant_timestamp_sec */
            merchant_timestamp_sec?: (number|null);
        }

        /** Represents a PaymentRequest. */
        class PaymentRequest implements IPaymentRequest {

            /**
             * Constructs a new PaymentRequest.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IPaymentRequest);

            /** PaymentRequest merchant_id. */
            public merchant_id: number;

            /** PaymentRequest merchant_nonce. */
            public merchant_nonce: Uint8Array;

            /** PaymentRequest amount_grosze. */
            public amount_grosze: number;

            /** PaymentRequest category. */
            public category: mtarcza.v1.ProductCategory;

            /** PaymentRequest merchant_timestamp_sec. */
            public merchant_timestamp_sec: number;

            /**
             * Creates a new PaymentRequest instance using the specified properties.
             * @param [properties] Properties to set
             * @returns PaymentRequest instance
             */
            public static create(properties?: mtarcza.v1.IPaymentRequest): mtarcza.v1.PaymentRequest;

            /**
             * Encodes the specified PaymentRequest message. Does not implicitly {@link mtarcza.v1.PaymentRequest.verify|verify} messages.
             * @param message PaymentRequest message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IPaymentRequest, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a PaymentRequest message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns PaymentRequest
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.PaymentRequest;

            /**
             * Verifies a PaymentRequest message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a PaymentRequest message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns PaymentRequest
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.PaymentRequest;

            /**
             * Creates a plain object from a PaymentRequest message. Also converts values to other types if specified.
             * @param message PaymentRequest
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.PaymentRequest, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this PaymentRequest to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for PaymentRequest
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a PaymentReceipt. */
        interface IPaymentReceipt {

            /** PaymentReceipt wallet_cert */
            wallet_cert?: (mtarcza.v1.ISignedEnvelope|null);

            /** PaymentReceipt merchant_id */
            merchant_id?: (number|null);

            /** PaymentReceipt merchant_nonce */
            merchant_nonce?: (Uint8Array|null);

            /** PaymentReceipt amount_grosze */
            amount_grosze?: (number|null);

            /** PaymentReceipt cumulative_spent_grosze */
            cumulative_spent_grosze?: (number|null);

            /** PaymentReceipt category */
            category?: (mtarcza.v1.ProductCategory|null);

            /** PaymentReceipt tx_seq */
            tx_seq?: (number|null);

            /** PaymentReceipt prev_tx_hash */
            prev_tx_hash?: (Uint8Array|null);

            /** PaymentReceipt prescription_cert */
            prescription_cert?: (mtarcza.v1.ISignedEnvelope|null);

            /** PaymentReceipt merchant_timestamp_sec */
            merchant_timestamp_sec?: (number|null);
        }

        /** Represents a PaymentReceipt. */
        class PaymentReceipt implements IPaymentReceipt {

            /**
             * Constructs a new PaymentReceipt.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IPaymentReceipt);

            /** PaymentReceipt wallet_cert. */
            public wallet_cert?: (mtarcza.v1.ISignedEnvelope|null);

            /** PaymentReceipt merchant_id. */
            public merchant_id: number;

            /** PaymentReceipt merchant_nonce. */
            public merchant_nonce: Uint8Array;

            /** PaymentReceipt amount_grosze. */
            public amount_grosze: number;

            /** PaymentReceipt cumulative_spent_grosze. */
            public cumulative_spent_grosze: number;

            /** PaymentReceipt category. */
            public category: mtarcza.v1.ProductCategory;

            /** PaymentReceipt tx_seq. */
            public tx_seq: number;

            /** PaymentReceipt prev_tx_hash. */
            public prev_tx_hash: Uint8Array;

            /** PaymentReceipt prescription_cert. */
            public prescription_cert?: (mtarcza.v1.ISignedEnvelope|null);

            /** PaymentReceipt merchant_timestamp_sec. */
            public merchant_timestamp_sec: number;

            /**
             * Creates a new PaymentReceipt instance using the specified properties.
             * @param [properties] Properties to set
             * @returns PaymentReceipt instance
             */
            public static create(properties?: mtarcza.v1.IPaymentReceipt): mtarcza.v1.PaymentReceipt;

            /**
             * Encodes the specified PaymentReceipt message. Does not implicitly {@link mtarcza.v1.PaymentReceipt.verify|verify} messages.
             * @param message PaymentReceipt message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IPaymentReceipt, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a PaymentReceipt message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns PaymentReceipt
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.PaymentReceipt;

            /**
             * Verifies a PaymentReceipt message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a PaymentReceipt message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns PaymentReceipt
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.PaymentReceipt;

            /**
             * Creates a plain object from a PaymentReceipt message. Also converts values to other types if specified.
             * @param message PaymentReceipt
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.PaymentReceipt, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this PaymentReceipt to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for PaymentReceipt
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a QrFrame. */
        interface IQrFrame {

            /** QrFrame primary */
            primary?: (mtarcza.v1.ISignedEnvelope|null);

            /** QrFrame gossip */
            gossip?: (mtarcza.v1.ISignedEnvelope|null);
        }

        /** Represents a QrFrame. */
        class QrFrame implements IQrFrame {

            /**
             * Constructs a new QrFrame.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IQrFrame);

            /** QrFrame primary. */
            public primary?: (mtarcza.v1.ISignedEnvelope|null);

            /** QrFrame gossip. */
            public gossip?: (mtarcza.v1.ISignedEnvelope|null);

            /**
             * Creates a new QrFrame instance using the specified properties.
             * @param [properties] Properties to set
             * @returns QrFrame instance
             */
            public static create(properties?: mtarcza.v1.IQrFrame): mtarcza.v1.QrFrame;

            /**
             * Encodes the specified QrFrame message. Does not implicitly {@link mtarcza.v1.QrFrame.verify|verify} messages.
             * @param message QrFrame message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IQrFrame, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a QrFrame message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns QrFrame
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.QrFrame;

            /**
             * Verifies a QrFrame message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a QrFrame message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns QrFrame
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.QrFrame;

            /**
             * Creates a plain object from a QrFrame message. Also converts values to other types if specified.
             * @param message QrFrame
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.QrFrame, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this QrFrame to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for QrFrame
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a DistrictFlowEdge. */
        interface IDistrictFlowEdge {

            /** DistrictFlowEdge from_district */
            from_district?: (number|null);

            /** DistrictFlowEdge to_district */
            to_district?: (number|null);

            /** DistrictFlowEdge crossing_count */
            crossing_count?: (number|null);
        }

        /** Represents a DistrictFlowEdge. */
        class DistrictFlowEdge implements IDistrictFlowEdge {

            /**
             * Constructs a new DistrictFlowEdge.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.IDistrictFlowEdge);

            /** DistrictFlowEdge from_district. */
            public from_district: number;

            /** DistrictFlowEdge to_district. */
            public to_district: number;

            /** DistrictFlowEdge crossing_count. */
            public crossing_count: number;

            /**
             * Creates a new DistrictFlowEdge instance using the specified properties.
             * @param [properties] Properties to set
             * @returns DistrictFlowEdge instance
             */
            public static create(properties?: mtarcza.v1.IDistrictFlowEdge): mtarcza.v1.DistrictFlowEdge;

            /**
             * Encodes the specified DistrictFlowEdge message. Does not implicitly {@link mtarcza.v1.DistrictFlowEdge.verify|verify} messages.
             * @param message DistrictFlowEdge message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.IDistrictFlowEdge, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a DistrictFlowEdge message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns DistrictFlowEdge
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.DistrictFlowEdge;

            /**
             * Verifies a DistrictFlowEdge message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a DistrictFlowEdge message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns DistrictFlowEdge
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.DistrictFlowEdge;

            /**
             * Creates a plain object from a DistrictFlowEdge message. Also converts values to other types if specified.
             * @param message DistrictFlowEdge
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.DistrictFlowEdge, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this DistrictFlowEdge to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for DistrictFlowEdge
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }

        /** Properties of a SyncUpload. */
        interface ISyncUpload {

            /** SyncUpload merchant_id */
            merchant_id?: (number|null);

            /** SyncUpload district_id */
            district_id?: (number|null);

            /** SyncUpload receipts */
            receipts?: (mtarcza.v1.ISignedEnvelope[]|null);

            /** SyncUpload flows */
            flows?: (mtarcza.v1.IDistrictFlowEdge[]|null);

            /** SyncUpload rejected_tx_hashes */
            rejected_tx_hashes?: (Uint8Array[]|null);
        }

        /** Represents a SyncUpload. */
        class SyncUpload implements ISyncUpload {

            /**
             * Constructs a new SyncUpload.
             * @param [properties] Properties to set
             */
            constructor(properties?: mtarcza.v1.ISyncUpload);

            /** SyncUpload merchant_id. */
            public merchant_id: number;

            /** SyncUpload district_id. */
            public district_id: number;

            /** SyncUpload receipts. */
            public receipts: mtarcza.v1.ISignedEnvelope[];

            /** SyncUpload flows. */
            public flows: mtarcza.v1.IDistrictFlowEdge[];

            /** SyncUpload rejected_tx_hashes. */
            public rejected_tx_hashes: Uint8Array[];

            /**
             * Creates a new SyncUpload instance using the specified properties.
             * @param [properties] Properties to set
             * @returns SyncUpload instance
             */
            public static create(properties?: mtarcza.v1.ISyncUpload): mtarcza.v1.SyncUpload;

            /**
             * Encodes the specified SyncUpload message. Does not implicitly {@link mtarcza.v1.SyncUpload.verify|verify} messages.
             * @param message SyncUpload message or plain object to encode
             * @param [writer] Writer to encode to
             * @returns Writer
             */
            public static encode(message: mtarcza.v1.ISyncUpload, writer?: $protobuf.Writer): $protobuf.Writer;

            /**
             * Decodes a SyncUpload message from the specified reader or buffer.
             * @param reader Reader or buffer to decode from
             * @param [length] Message length if known beforehand
             * @returns SyncUpload
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): mtarcza.v1.SyncUpload;

            /**
             * Verifies a SyncUpload message.
             * @param message Plain object to verify
             * @returns `null` if valid, otherwise the reason why it is not
             */
            public static verify(message: { [k: string]: any }): (string|null);

            /**
             * Creates a SyncUpload message from a plain object. Also converts values to their respective internal types.
             * @param object Plain object
             * @returns SyncUpload
             */
            public static fromObject(object: { [k: string]: any }): mtarcza.v1.SyncUpload;

            /**
             * Creates a plain object from a SyncUpload message. Also converts values to other types if specified.
             * @param message SyncUpload
             * @param [options] Conversion options
             * @returns Plain object
             */
            public static toObject(message: mtarcza.v1.SyncUpload, options?: $protobuf.IConversionOptions): { [k: string]: any };

            /**
             * Converts this SyncUpload to JSON.
             * @returns JSON object
             */
            public toJSON(): { [k: string]: any };

            /**
             * Gets the default type url for SyncUpload
             * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
             * @returns The default type url
             */
            public static getTypeUrl(typeUrlPrefix?: string): string;
        }
    }
}
