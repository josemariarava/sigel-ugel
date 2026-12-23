import { Button, Toast, ToastBody, ToastFooter, ToastTitle } from '@fluentui/react-components'

export function buildMostrarToast(dispatchToast) {
    return (mensaje, tipo = 'success', opciones = {}) => {
        const { actionLabel, onAction, timeout } = opciones || {}
        const conAccion = Boolean(actionLabel && onAction)
        dispatchToast(
            <Toast>
                <ToastTitle>{tipo === 'success' ? '✅ Éxito' : '❌ Error'}</ToastTitle>
                <ToastBody>{mensaje}</ToastBody>
                {conAccion && (
                    <ToastFooter>
                        <Button appearance="primary" size="small" onClick={onAction}>
                            {actionLabel}
                        </Button>
                    </ToastFooter>
                )}
            </Toast>,
            { intent: tipo, timeout: timeout ?? (conAccion ? 10000 : 3000) }
        )
    }
}
