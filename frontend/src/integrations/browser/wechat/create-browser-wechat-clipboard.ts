import type {
	WechatClipboardCopyOptions,
	WechatClipboardPort,
	WechatClipboardPreparationOptions,
	WechatClipboardResult,
} from "../../../contracts/ports/wechat-clipboard-port";
import type { BackgroundAssetCache } from "./wechat-background-images";
import { executeLegacyWechatCopy } from "./wechat-clipboard-copy-legacy";
import { createPngCopyTransaction } from "./wechat-clipboard-copy-png";
import { createPortableCopyTransaction } from "./wechat-clipboard-copy-portable";
import {
	executeModernCopyTransaction,
	isModernClipboardRuntime,
	type PrestartedModernClipboardWrite,
	type ReadyPreviewResolution,
	resolveReadyPreview,
	type WechatClipboardCopySharedState,
} from "./wechat-clipboard-copy-transaction";
import type { BrowserWechatClipboardRuntime } from "./wechat-clipboard-runtime";
import {
	hasValidPngCopyOptions,
	previewReady,
} from "./wechat-copy-preconditions";
import {
	createWechatMathVectorAtlasCache,
	createWechatMathVectorAtlasLoaderIfConfigured,
	type WechatMathVectorAtlasLoader,
} from "./wechat-math-vector-portable";
import {
	type BackgroundPreparationCache,
	coalescedBackgroundPreparation,
	type PreparedClipboardPayload,
	type PreparedClipboardPayloadCache,
	preparedClipboardPayload,
} from "./wechat-prepared-payload";
import {
	cachedPreviewGeometryMeasurement,
	type PreviewGeometryMeasurementCache,
	preparePreviewGeometryOnly,
} from "./wechat-preview-geometry-cache";
import { rememberPreviewWidthValue } from "./wechat-preview-measurement";
import type { WechatClipboardCopyGuard } from "./wechat-source-freshness";

export {
	CLIPBOARD_COMMIT_TIMEOUT_MS,
	type PrestartedModernClipboardWrite,
} from "./wechat-clipboard-copy-transaction";
export type {
	BrowserWechatClipboardRuntime,
	ClipboardItemConstructor,
} from "./wechat-clipboard-runtime";

export type BrowserWechatClipboardPort = WechatClipboardPort &
	Readonly<{
		copyWithPrestartedWrite: (
			preview: HTMLElement,
			options: WechatClipboardCopyOptions,
			prestartedWrite: PrestartedModernClipboardWrite,
		) => Promise<WechatClipboardResult>;
	}>;
export {
	MAX_WECHAT_PNG_DIMENSION,
	MAX_WECHAT_PNG_PIXELS,
	MAX_WECHAT_PNG_TOTAL_BYTES,
	MAX_WECHAT_PNG_TOTAL_PIXELS,
	MAX_WECHAT_PNG_UPLOAD_CONCURRENCY,
	MAX_WECHAT_PNG_VISUALS,
	WECHAT_CLIPBOARD_TRANSACTION_TIMEOUT_MS,
	WECHAT_PNG_RASTERIZATION_TIMEOUT_MS,
	WECHAT_PNG_TRANSACTION_TIMEOUT_MS,
} from "./wechat-png-conversion-policy";

type PreparedPayloadOwner = "background" | "copy";

class OwnedPreparedPayloadCache extends WeakMap<
	HTMLElement,
	PreparedClipboardPayload
> {
	constructor(
		private readonly backing: PreparedClipboardPayloadCache,
		private readonly owners: WeakMap<
			PreparedClipboardPayload,
			PreparedPayloadOwner
		>,
		private readonly owner: PreparedPayloadOwner,
	) {
		super();
	}

	override delete(key: HTMLElement): boolean {
		return this.backing.delete(key);
	}

	override get(key: HTMLElement): PreparedClipboardPayload | undefined {
		return this.backing.get(key);
	}

	override has(key: HTMLElement): boolean {
		return this.backing.has(key);
	}

	override set(key: HTMLElement, value: PreparedClipboardPayload): this {
		this.owners.set(value, this.owner);
		this.backing.set(key, value);
		return this;
	}
}

export function createBrowserWechatClipboard(
	runtime: BrowserWechatClipboardRuntime,
): BrowserWechatClipboardPort {
	const backgroundAssetCache: BackgroundAssetCache = new Map();
	const preparedPayloads: PreparedClipboardPayloadCache = new WeakMap();
	const preparedPayloadOwners = new WeakMap<
		PreparedClipboardPayload,
		PreparedPayloadOwner
	>();
	const copyPreparedPayloads = new OwnedPreparedPayloadCache(
		preparedPayloads,
		preparedPayloadOwners,
		"copy",
	);
	const backgroundPreparedPayloads = new OwnedPreparedPayloadCache(
		preparedPayloads,
		preparedPayloadOwners,
		"background",
	);
	const activeForegroundCopies = new WeakMap<HTMLElement, number>();
	const backgroundPreparations: BackgroundPreparationCache = new WeakMap();
	const geometryMeasurements: PreviewGeometryMeasurementCache = new WeakMap();
	const mathVectorAtlasCache = createWechatMathVectorAtlasCache();
	const mathVectorAtlasLoader: WechatMathVectorAtlasLoader | undefined =
		createWechatMathVectorAtlasLoaderIfConfigured(
			runtime,
			mathVectorAtlasCache,
		);
	let preparationSequence = 0;
	const nextPreparationSequence = (): number => {
		preparationSequence += 1;
		return preparationSequence;
	};
	const shared: WechatClipboardCopySharedState = {
		backgroundAssetCache,
		geometryMeasurements,
		mathVectorAtlasLoader,
		nextPreparationSequence,
		preparedPayloads: copyPreparedPayloads,
		runtime,
	};
	const legacyShared: WechatClipboardCopySharedState = {
		...shared,
		preparedPayloads: backgroundPreparedPayloads,
	};
	const trackForegroundPreview = (target: HTMLElement): void => {
		activeForegroundCopies.set(
			target,
			(activeForegroundCopies.get(target) ?? 0) + 1,
		);
	};
	const untrackForegroundPreview = (target: HTMLElement): void => {
		const remaining = (activeForegroundCopies.get(target) ?? 1) - 1;
		if (remaining > 0) activeForegroundCopies.set(target, remaining);
		else activeForegroundCopies.delete(target);
	};

	const runCopy = async (
		preview: HTMLElement,
		options: WechatClipboardCopyOptions = {},
		prestartedWrite?: PrestartedModernClipboardWrite,
	): Promise<WechatClipboardResult> => {
		const pngConversionEnabled = true === options.pngConversionEnabled;
		const staleColdCopyResult = (): WechatClipboardResult =>
			pngConversionEnabled
				? {
						code: "wechat-png-rasterization-cancelled",
						sideEffects: "none",
						status: "failed",
					}
				: { code: "wechat-copy-failed", status: "failed" };
		if (
			prestartedWrite?.isColdSourceFresh &&
			!prestartedWrite.isColdSourceFresh()
		) {
			prestartedWrite.disposeColdSourceFreshness?.();
			prestartedWrite.reject(new Error("wechat-copy-stale"));
			return staleColdCopyResult();
		}
		const hiddenFormalPreview =
			Boolean(options.resolvePreview) &&
			preview.classList.contains("easymde-preview-surface-hidden");
		if (!hiddenFormalPreview && !previewReady(preview)) {
			prestartedWrite?.disposeColdSourceFreshness?.();
			prestartedWrite?.reject(new Error("wechat-preview-unavailable"));
			return {
				code: "wechat-preview-unavailable",
				...(pngConversionEnabled ? { sideEffects: "none" as const } : {}),
				status: "failed",
			};
		}

		const copyGuard: WechatClipboardCopyGuard = {
			isCurrent: options.isCurrent,
			signal: options.signal,
		};
		const copyWasCancelled = (): boolean =>
			Boolean(options.signal?.aborted) ||
			Boolean(options.isCurrent && !options.isCurrent());
		const requiresPreviewResolution = Boolean(
			options.resolvePreview &&
				(hiddenFormalPreview ||
					preview.querySelector("[data-easymde-preview-window-spacer]")),
		);
		if (pngConversionEnabled && (!runtime.write || !runtime.clipboardItem)) {
			prestartedWrite?.disposeColdSourceFreshness?.();
			prestartedWrite?.reject(new Error("wechat-png-clipboard-failed"));
			return {
				code: "wechat-png-clipboard-failed",
				sideEffects: "none",
				status: "failed",
			};
		}
		if (pngConversionEnabled && !hasValidPngCopyOptions(options)) {
			prestartedWrite?.disposeColdSourceFreshness?.();
			prestartedWrite?.reject(new Error("wechat-png-rasterization-failed"));
			return {
				code: "wechat-png-rasterization-failed",
				sideEffects: "none",
				status: "failed",
			};
		}
		if (copyWasCancelled()) {
			prestartedWrite?.disposeColdSourceFreshness?.();
			prestartedWrite?.reject(new Error("wechat-copy-cancelled"));
			return staleColdCopyResult();
		}

		if (isModernClipboardRuntime(runtime)) {
			let readyPreview: ReadyPreviewResolution | null = null;
			let copySettled = false;
			const trackedPreviews: HTMLElement[] = [preview];
			trackForegroundPreview(preview);
			try {
				// Claim a matching hidden geometry lease synchronously with the user
				// activation. Theme/mode layout work may make the Preview visible
				// before the async resolver runs; once claimed, the foreground copy
				// owns the lease and background preparation cannot abort its host.
				const foregroundGeometryMeasurement = pngConversionEnabled
					? cachedPreviewGeometryMeasurement(
							preview,
							runtime,
							geometryMeasurements,
						)
					: null;
				readyPreview = resolveReadyPreview(
					preview,
					options,
					requiresPreviewResolution,
				);
				if (requiresPreviewResolution) {
					void readyPreview.promise.then(
						(resolved) => {
							if (!copySettled && resolved !== preview) {
								trackedPreviews.push(resolved);
								trackForegroundPreview(resolved);
							}
						},
						() => undefined,
					);
				}
				const transaction = pngConversionEnabled
					? createPngCopyTransaction({
							copyGuard,
							copyWasCancelled,
							deadlineMs: prestartedWrite?.deadlineMs,
							disposeColdSourceFreshness:
								prestartedWrite?.disposeColdSourceFreshness,
							foregroundGeometryMeasurement,
							isColdSourceFresh: prestartedWrite?.isColdSourceFresh,
							options,
							preview,
							readyPreview,
							shared,
						})
					: createPortableCopyTransaction({
							copyGuard,
							copyWasCancelled,
							deadlineMs: prestartedWrite?.deadlineMs,
							disposeColdSourceFreshness:
								prestartedWrite?.disposeColdSourceFreshness,
							isColdSourceFresh: prestartedWrite?.isColdSourceFresh,
							preview,
							readyPreview,
							requiresPreviewResolution,
							shared,
						});
				return await executeModernCopyTransaction(
					runtime,
					options,
					copyWasCancelled,
					transaction,
					prestartedWrite,
				);
			} catch (error: unknown) {
				readyPreview?.abort();
				prestartedWrite?.disposeColdSourceFreshness?.();
				prestartedWrite?.reject(error);
				throw error;
			} finally {
				copySettled = true;
				trackedPreviews.forEach(untrackForegroundPreview);
			}
		}

		prestartedWrite?.disposeColdSourceFreshness?.();
		prestartedWrite?.reject(new Error("wechat-clipboard-unsupported"));

		if (pngConversionEnabled) {
			return {
				code: "wechat-png-clipboard-failed",
				sideEffects: "none",
				status: "failed",
			};
		}

		if (requiresPreviewResolution) {
			return { code: "wechat-copy-failed", status: "failed" };
		}

		return executeLegacyWechatCopy(preview, legacyShared);
	};

	return {
		releasePrepared(preview: HTMLElement): void {
			const prepared = preparedPayloads.get(preview);
			if (!prepared) return;
			preparedPayloads.delete(preview);
			const hasActiveCopy = (activeForegroundCopies.get(preview) ?? 0) > 0;
			const isCopyOwned =
				"copy" === preparedPayloadOwners.get(prepared) && hasActiveCopy;
			const deferContentBoxesCleanup = (): void => {
				const cleanupContentBoxes = (): void => {
					if (preparedPayloads.get(preview) !== prepared) {
						prepared.contentBoxes?.cleanup();
					}
				};
				void prepared.promise.then(cleanupContentBoxes, cleanupContentBoxes);
			};
			if (isCopyOwned) {
				if (prepared.payload) {
					prepared.contentBoxes?.cleanup();
				} else {
					deferContentBoxesCleanup();
				}
			} else if (hasActiveCopy && !prepared.payload) {
				prepared.backgroundCancel?.();
				deferContentBoxesCleanup();
			} else {
				prepared.backgroundCancel?.();
				prepared.cancel?.();
				prepared.contentBoxes?.cleanup();
			}
			if (prepared.fallback?.contentBoxes !== prepared.contentBoxes) {
				prepared.fallback?.contentBoxes?.cleanup();
			}
		},
		rememberPreviewWidth(preview: HTMLElement): void {
			rememberPreviewWidthValue(preview);
		},
		async prepare(
			preview: HTMLElement,
			options: WechatClipboardPreparationOptions = {},
		): Promise<void> {
			if (!previewReady(preview)) return;
			if (options.geometryOnly) {
				await preparePreviewGeometryOnly(
					preview,
					runtime,
					geometryMeasurements,
					options.signal,
				);
				return;
			}
			if (options.background) {
				await coalescedBackgroundPreparation(
					preview,
					runtime,
					backgroundAssetCache,
					backgroundPreparedPayloads,
					backgroundPreparations,
					nextPreparationSequence,
					options.signal,
					mathVectorAtlasLoader,
				);
				return;
			}
			await preparedClipboardPayload(
				preview,
				runtime,
				backgroundAssetCache,
				backgroundPreparedPayloads,
				nextPreparationSequence,
				true,
				false,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				mathVectorAtlasLoader,
			).promise;
		},
		copy(
			preview: HTMLElement,
			options: WechatClipboardCopyOptions = {},
		): Promise<WechatClipboardResult> {
			return runCopy(preview, options);
		},
		copyWithPrestartedWrite(
			preview: HTMLElement,
			options: WechatClipboardCopyOptions,
			prestartedWrite: PrestartedModernClipboardWrite,
		): Promise<WechatClipboardResult> {
			return runCopy(preview, options, prestartedWrite);
		},
	};
}
