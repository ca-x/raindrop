use hickory_resolver::{TokioResolver, net::NetError};

/// Android has no active link at offline startup, and can switch networks
/// without restarting the process. Defer lookup configuration until use there;
/// keep the normal long-lived resolver and cache on servers and desktops.
pub(crate) struct SystemDns {
    #[cfg(target_os = "android")]
    build: fn() -> Result<TokioResolver, NetError>,
    #[cfg(not(target_os = "android"))]
    resolver: TokioResolver,
}

impl SystemDns {
    pub(crate) fn new() -> Result<Self, NetError> {
        Self::with_factory(|| TokioResolver::builder_tokio()?.build())
    }

    pub(crate) fn with_factory(
        build: fn() -> Result<TokioResolver, NetError>,
    ) -> Result<Self, NetError> {
        Ok(Self {
            #[cfg(target_os = "android")]
            build,
            #[cfg(not(target_os = "android"))]
            resolver: build()?,
        })
    }

    pub(crate) fn current(&self) -> Result<TokioResolver, NetError> {
        #[cfg(target_os = "android")]
        return (self.build)();
        #[cfg(not(target_os = "android"))]
        Ok(self.resolver.clone())
    }
}
